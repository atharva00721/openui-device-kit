#include <spectre/panel.hpp>
#include "lvgl.h"
#include "src/misc/cache/instance/lv_image_cache.h"
#if LV_USE_LODEPNG
extern "C" unsigned lodepng_decode32(unsigned char** out, unsigned* w, unsigned* h,
                                     const unsigned char* in, std::size_t insize);
#endif
#include <algorithm>
#include <cerrno>
#include <cmath>
#include <cstdlib>
#include <limits>
#include <map>
#include <memory>
#include <new>
#include <string>
#include <utility>
#include <vector>

namespace spectre {
namespace {
using Row=std::vector<std::string>;
constexpr int W=width,H=height;
constexpr std::size_t max_image_png_bytes=3000;
constexpr std::size_t max_image_b64_bytes=4000;
constexpr std::size_t max_image_record_bytes=4080;
constexpr unsigned max_image_dim=240;
constexpr std::size_t max_code_line_bytes=48;
constexpr std::size_t max_code_lines=5;
constexpr std::size_t max_code_record_bytes=510;
const lv_font_t* large_font() noexcept{
#if LV_FONT_MONTSERRAT_28
  return &lv_font_montserrat_28;
#else
  return LV_FONT_DEFAULT;
#endif
}
const lv_font_t* medium_font() noexcept{
#if LV_FONT_MONTSERRAT_18
  return &lv_font_montserrat_18;
#else
  return LV_FONT_DEFAULT;
#endif
}
const lv_font_t* code_font() noexcept{
#if LV_FONT_UNSCII_8
  return &lv_font_unscii_8;
#else
  return LV_FONT_DEFAULT;
#endif
}
bool ascii(std::string_view s){
  for(unsigned char c:s)if(c<32||c>126)return false;
  return true;
}
bool visible(std::string_view s){return s.find_first_not_of(' ')!=std::string_view::npos;}
bool tag_size(std::string_view size){return size=="sm"||size=="md"||size=="lg";}
bool tag_variant(std::string_view tone){
  return tone=="neutral"||tone=="info"||tone=="success"||tone=="warning"||tone=="danger";
}
int hex_nybble(char c) noexcept{
  if(c>='0'&&c<='9')return c-'0';
  if(c>='a'&&c<='f')return c-'a'+10;
  return -1;
}
bool code_line(std::string_view hex,std::string* output,bool& nonblank){
  if(hex.size()>2*max_code_line_bytes||hex.size()%2)return false;
  for(std::size_t i=0;i<hex.size();i+=2){
    const int hi=hex_nybble(hex[i]),lo=hex_nybble(hex[i+1]);
    if(hi<0||lo<0)return false;
    const int byte=hi*16+lo;
    if(byte<32||byte>126)return false;
    if(byte!=32)nonblank=true;
    if(output)output->push_back(static_cast<char>(byte));
  }
  return true;
}
bool identity(std::string_view id){
  if(id.empty()||id.size()>max_identity_bytes)return false;
  for(char c:id)if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='.'||c=='_'||c=='-'||c==':'))return false;
  return true;
}
bool integer(const std::string& s,unsigned max){
  if(s.empty()||s.size()>3)return false;
  unsigned n=0;
  for(char c:s){if(c<'0'||c>'9')return false;n=n*10+unsigned(c-'0');}
  return n<=max;
}
bool integer_range(const std::string& s,unsigned min,unsigned max,unsigned& out){
  if(s.empty()||s.size()>3)return false;
  unsigned n=0;
  for(char c:s){if(c<'0'||c>'9')return false;n=n*10+unsigned(c-'0');}
  if(n<min||n>max)return false;
  out=n;
  return true;
}
int b64_val(unsigned char c) noexcept{
  if(c>='A'&&c<='Z')return c-'A';
  if(c>='a'&&c<='z')return c-'a'+26;
  if(c>='0'&&c<='9')return c-'0'+52;
  if(c=='+')return 62;
  if(c=='/')return 63;
  return -1;
}
bool decode_base64(std::string_view b64,std::vector<std::uint8_t>* out,std::size_t& decoded_size){
  if(b64.empty()||b64.size()>max_image_b64_bytes||(b64.size()%4)!=0)return false;
  std::size_t pad=0;
  if(b64.size()>=2&&b64[b64.size()-1]=='='&&b64[b64.size()-2]=='=')pad=2;
  else if(b64[b64.size()-1]=='=')pad=1;
  const std::size_t out_len=(b64.size()/4)*3-pad;
  if(out_len==0)return false;
  if(out){out->clear();out->reserve(out_len);}
  for(std::size_t i=0;i<b64.size();i+=4){
    const bool last=(i+4==b64.size());
    const unsigned char c0=static_cast<unsigned char>(b64[i]);
    const unsigned char c1=static_cast<unsigned char>(b64[i+1]);
    const unsigned char c2=static_cast<unsigned char>(b64[i+2]);
    const unsigned char c3=static_cast<unsigned char>(b64[i+3]);
    const int v0=b64_val(c0),v1=b64_val(c1);
    const int v2=(last&&pad==2)?0:b64_val(c2);
    const int v3=(last&&pad>=1)?0:b64_val(c3);
    if(v0<0||v1<0||v2<0||v3<0)return false;
    if(!last&&(c2=='='||c3=='='))return false;
    if(last&&pad==2&&(c2!='='||c3!='='||(v1&0x0f)!=0))return false;
    if(last&&pad==1&&(c3!='='||(v2&0x03)!=0))return false;
    if(out){
      const std::uint32_t n=(static_cast<std::uint32_t>(v0)<<18)|
        (static_cast<std::uint32_t>(v1)<<12)|(static_cast<std::uint32_t>(v2)<<6)|
        static_cast<std::uint32_t>(v3);
      out->push_back(static_cast<std::uint8_t>((n>>16)&0xff));
      if(out->size()<out_len)out->push_back(static_cast<std::uint8_t>((n>>8)&0xff));
      if(out->size()<out_len)out->push_back(static_cast<std::uint8_t>(n&0xff));
    }
  }
  decoded_size=out_len;
  return true;
}
bool check_png_header(const std::vector<std::uint8_t>& png,unsigned& out_w,unsigned& out_h) noexcept{
  static constexpr std::uint8_t sig[8]={0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a};
  if(png.size()<33)return false;
  for(int i=0;i<8;i++)if(png[i]!=sig[i])return false;
  auto be32=[&png](std::size_t off)->std::uint32_t{
    return (static_cast<std::uint32_t>(png[off])<<24)|(static_cast<std::uint32_t>(png[off+1])<<16)|
      (static_cast<std::uint32_t>(png[off+2])<<8)|static_cast<std::uint32_t>(png[off+3]);
  };
  if(be32(8)!=13||png[12]!=0x49||png[13]!=0x48||png[14]!=0x44||png[15]!=0x52)return false;
  const std::uint32_t iw=be32(16),ih=be32(20);
  if(iw<1||iw>max_image_dim||ih<1||ih>max_image_dim)return false;
  out_w=iw;out_h=ih;
  return true;
}
bool decimal_value(const std::string& s,double& out){
  if(s.empty()||s.size()>32)return false;
  for(char c:s)if(!(c>='0'&&c<='9')&&c!='.'&&c!='+'&&c!='-'&&c!='e'&&c!='E')return false;
  char* end=nullptr;
  // Validate without changing errno in the host.
  const int saved_errno=errno;
  errno=0;const double d=std::strtod(s.c_str(),&end);
  const bool okay=errno==0 && std::isfinite(d) && end==s.c_str()+s.size();
  errno=saved_errno;
  if(okay)out=d;
  return okay;
}
bool decimal(const std::string& s){double d=0;return decimal_value(s,d);}
Row split(std::string_view line){
  Row fields;size_t start=0;
  for(;;){
    const size_t delimiter=line.find('|',start);
    fields.emplace_back(line.substr(start,delimiter==std::string_view::npos?delimiter:delimiter-start));
    if(delimiter==std::string_view::npos)break;
    start=delimiter+1;
  }
  return fields;
}
struct CheckedFrame {
  std::string banner;
  std::vector<Row> rows;
  std::string control;
  bool final=false;
};
Result parse(FrameV1 frame, CheckedFrame& out){
  if(frame.version!=wire_version)return {Error::UnsupportedVersion,"Unsupported snapshot wire version"};
  if(frame.records.size()>max_frame_bytes)return {Error::Limit,"Snapshot exceeds 8192 bytes"};
  bool composed=false,ended=false,tree_started=false;
  unsigned num=0,levels=0,applies=0,nodes=0,leaves=0;
  int y=77;
  std::vector<std::string> groups;
  auto remain=frame.records;
  for(;!remain.empty();){
    const auto end=remain.find('\n');
    const auto line=remain.substr(0,end);
    remain=end==std::string_view::npos?std::string_view{}:remain.substr(end+1);
    ++num;
    auto fail=[num](const char* why, Error code=Error::InvalidFrame){return Result{code,why,num};};
    if(num>max_records)return fail("Too many records",Error::Limit);
    if(line.empty()||!ascii(line))return fail("Record must contain printable ASCII");
    const bool is_image=line.size()>=6&&line.substr(0,6)=="IMAGE|";
    const bool is_code=line.size()>=5&&line.substr(0,5)=="CODE|";
    if(is_code){
      if(line.size()>max_code_record_bytes)return fail("CODE record exceeds 510 bytes",Error::Limit);
    }else if(is_image){
      if(line.size()>max_image_record_bytes)return fail("IMAGE record exceeds 4080 bytes",Error::Limit);
    }else if(line.size()>220){
      return fail("Record exceeds 220 bytes",Error::Limit);
    }
    Row f=split(line);
    for(std::size_t idx=0;idx<f.size();++idx){
      const bool image_payload=is_image&&idx==4,code_payload=is_code&&idx>=2;
      const std::size_t field_limit=image_payload?max_image_b64_bytes:code_payload?2*max_code_line_bytes:max_identity_bytes;
      if(f[idx].size()>field_limit)
        return fail(image_payload?"IMAGE payload exceeds 4000 bytes":code_payload?
          "CODE encoded line exceeds 96 bytes":"Field exceeds 64 bytes",Error::Limit);
    }
    if(num==1){
      if(f.size()!=2||f[0]!="BEGIN")return fail("Expected BEGIN|title");
      out.banner=std::move(f[1]);continue;
    }
    if(f[0]=="END"){
      if(f.size()!=2||(f[1]!="0"&&f[1]!="1")||!remain.empty())return fail("Expected one terminal END|0 or END|1");
      out.final=f[1]=="1";ended=true;break;
    }
    if(f[0]=="COMPOSE"){
      if(num!=2||f.size()!=1)return fail("COMPOSE may only follow BEGIN");
      composed=true;out.rows.push_back(std::move(f));continue;
    }
    if(f[0]=="GROUP"||f[0]=="CLOSE"){
      if(!composed)return fail("Groups require COMPOSE");
      if(f[0]=="CLOSE"){
        if(f.size()!=1||groups.empty())return fail("Unmatched CLOSE");
        groups.pop_back();
      }else{
        if(f.size()!=5||(f[1]!="Stack"&&f[1]!="Card"&&f[1]!="Buttons"))return fail("Invalid group type");
        if((f[2]!="row"&&f[2]!="column")||!integer(f[3],24))return fail("Invalid group direction or gap");
        if(!f[4].empty()&&(f[1]!="Card"||(f[4]!="outline"&&f[4]!="ghost"&&f[4]!="default")))return fail("Invalid Card variant");
        if(groups.size()>=6||++nodes>30)return fail("Layout exceeds tree bounds",Error::Limit);
        if(groups.empty()&&(tree_started||f[1]!="Stack"))return fail("Expected exactly one root Stack");
        if(!groups.empty()&&groups.back()=="Buttons")return fail("Buttons cannot contain groups");
        groups.push_back(f[1]);tree_started=true;
      }
      out.rows.push_back(std::move(f));continue;
    }
    if(composed){
      if(groups.empty())return fail("Widget must be placed below root Stack");
      if(groups.size()>5||++nodes>30)return fail("Layout exceeds tree bounds",Error::Limit);
      if(groups.back()=="Buttons"&&f[0]!="APPLY"&&f[0]!="INERT")return fail("Buttons only accepts button records");
    }
    if(f[0]=="DIVIDER"){
      if(f.size()!=1)return fail("DIVIDER takes no fields");
      y+=12;
    }else{
      if(f.size()<2||!visible(f[1]))return fail("Missing widget label");
      if(f[0]=="READOUT"){
        if(f.size()!=4||!decimal(f[2]))return fail("READOUT needs a finite number and unit field");
        y+=57;
      }else if(f[0]=="HISTORY"){
        if(f.size()<3||f.size()>20)return fail("HISTORY needs 1–18 samples");
        for(size_t i=2;i<f.size();i++)if(!integer(f[i],100))return fail("HISTORY samples must be integers 0–100");
        y+=82;
      }else if(f[0]=="LEVEL"){
        if(f.size()!=4||!identity(f[1])||!visible(f[2])||!integer(f[3],100))return fail("LEVEL needs a stable ID, label and value 0–100");
        if(++levels>1)return fail("Only one Level per snapshot");
        out.control=f[1];y+=68;
      }else if(f[0]=="APPLY"){
        if(f.size()!=2||++applies>1)return fail("Only one Apply per snapshot");
        y+=41;
      }else if(f[0]=="TEXT"){
        if(!composed||f.size()!=3||!integer(f[2],2))return fail("TEXT needs Compose and a font index 0–2");
      }else if(f[0]=="INERT"){
        if(!composed||f.size()!=2)return fail("INERT requires Compose");
      }else if(f[0]=="BADGE"){
        if(f.size()!=3||f[1].size()>32||
          (f[2]!="neutral"&&f[2]!="success"&&f[2]!="warning"&&f[2]!="danger"))
          return fail("BADGE needs a 1-32 byte label and tone (neutral, success, warning, danger)");
        y+=30;
      }else if(f[0]=="TAG"){
        if(f.size()!=4||f[1].size()>32||!tag_size(f[2])||!tag_variant(f[3]))
          return fail("TAG needs 1-32 byte text, size sm/md/lg, and a supported variant");
        y+=34;
      }else if(f[0]=="TAGS"){
        if(f.size()<3||f.size()>7||!tag_size(f[1]))
          return fail("TAGS needs size sm/md/lg and 1-5 labels");
        for(std::size_t i=2;i<f.size();i++){
          if(f[i].size()>32||!visible(f[i]))return fail("TAGS labels need 1-32 visible bytes");
        }
        y+=34;
      }else if(f[0]=="CALLOUT"){
        if(f.size()!=4||f[1].size()>48||
          (f[2]!="info"&&f[2]!="warning"&&f[2]!="error"&&f[2]!="success"&&f[2]!="neutral")||!visible(f[3]))
          return fail("CALLOUT needs 1-48 byte title, supported variant, and 1-64 byte description");
        y+=76;
      }else if(f[0]=="CODE"){
        if(f.size()<3||f.size()>2+max_code_lines||f[1].size()>20)
          return fail("CODE needs 1-20 byte language and 1-5 encoded lines");
        bool nonblank=false;
        for(std::size_t i=2;i<f.size();i++){
          if(!code_line(f[i],nullptr,nonblank))return fail("CODE lines need lowercase hex for printable ASCII");
        }
        if(!nonblank)return fail("CODE needs at least one non-blank source line");
        y+=42+18*static_cast<int>(f.size()-2);
      }else if(f[0]=="PROGRESS"){
        double val=0,max_val=0;
        if(f.size()!=4||!decimal_value(f[2],val)||!decimal_value(f[3],max_val)||
          val<0.0||max_val<=0.0||val>max_val)
          return fail("PROGRESS needs a label, finite value 0..max, and positive max");
        y+=48;
      }else if(f[0]=="IMAGE"){
        unsigned iw=0,ih=0;
        std::size_t decoded_size=0;
        if(f.size()!=5||!integer_range(f[2],1,max_image_dim,iw)||!integer_range(f[3],1,max_image_dim,ih)||
          !decode_base64(f[4],nullptr,decoded_size))
          return fail("IMAGE needs alt (1-64 bytes), width/height (1-240), and valid base64 PNG");
        if(decoded_size>max_image_png_bytes)
          return fail("IMAGE decoded payload exceeds 3000 bytes",Error::Limit);
        y+=static_cast<int>(ih)+8;
      }else return fail("Unknown widget record");
    }
    if(!composed&&y>H)return fail("Panel height exceeds 360 pixels",Error::Limit);
    ++leaves;out.rows.push_back(std::move(f));
  }
  if(!ended)return {Error::InvalidFrame,"Missing END|0 or END|1",num};
  if(composed&&(!tree_started||!groups.empty()))return {Error::InvalidFrame,"Unclosed or missing root Stack",num};
  if(out.final&&(!leaves||!visible(out.banner)))return {Error::InvalidFrame,"Final frame needs a title and a visible widget",num};
  if(out.final&&applies>levels)return {Error::InvalidFrame,"Apply requires a Level",num};
  return {};
}
// A tiny three-row semantic layout. No scaling, clipping, nesting or scrolling.
constexpr int mono_margin=3;
struct MonoText {
  std::string heading,status,value;
};
bool fits_mono_text(const std::string& line,const lv_font_t* font,int max_height){
  lv_point_t size{};
  lv_text_get_size(&size,line.c_str(),font,0,0,mono_width-2*mono_margin,LV_TEXT_FLAG_EXPAND);
  return visible(line)&&size.x<=mono_width-2*mono_margin&&size.y<=max_height;
}
Result mono_text(const CheckedFrame& f,MonoText& t){
  if(!f.final)return {Error::NotFinal,"128x64 requires a final read-only frame"};
  if(!f.control.empty())return {Error::NotReadOnly,"128x64 does not support controls"};
  const auto& rows=f.rows;
  if(rows.size()==1&&rows[0][0]=="READOUT"){
    t={f.banner,rows[0][1],rows[0][2]+rows[0][3]};
  }else if(rows.size()==5&&rows[0][0]=="COMPOSE"&&rows[1][0]=="GROUP"&&
    rows[1][1]=="Stack"&&rows[1][2]=="column"&&rows[2][0]=="TEXT"&&rows[4][0]=="CLOSE"){
    if(rows[3][0]=="READOUT"&&rows[3][1]==f.banner)t={f.banner,rows[2][1],rows[3][2]+rows[3][3]};
    else if(rows[3][0]=="TEXT")t={f.banner,rows[2][1],rows[3][1]};
    else return {Error::InvalidFrame,"128x64 body must be one Readout matching the heading, or one Text value"};
  }else{
    return {Error::InvalidFrame,"128x64 requires one Readout, or a column Stack with status and one value"};
  }
  if(!fits_mono_text(t.heading,LV_FONT_DEFAULT,17)||!fits_mono_text(t.status,LV_FONT_DEFAULT,19)||
      !fits_mono_text(t.value,medium_font(),22))
    return {Error::Limit,"128x64 heading, status or value does not fit the native font"};
  return {};
}
} // namespace

struct Panel::Impl {
  explicit Impl(Panel& p) : owner(p) {}
  Panel& owner;
  lv_obj_t* screen=nullptr;
  lv_obj_t* scroll_surface=nullptr;
  Viewport view{};
  Theme theme{};
  MonoText mono_content{"SPECTRE","WAITING","--"};
  bool mono() const noexcept {return view.width==mono_width&&view.height==mono_height;}
  bool pending_theme=false;
  bool keep_scroll=false;
  bool compact() const noexcept { return view.width!=W||view.height!=H; }
  bool press=false,ready=false,pending_render=false,pending_ready=false,failed=false,ignore_edit=false;
  Phase phase=Phase::Idle;
  std::string document;
  std::string banner="Waiting for OpenUI";
  std::vector<Row> current;
  struct LevelState{ int value; bool touched; };
  std::map<std::string,LevelState> levels;
  std::string current_level;
  lv_obj_t *control=nullptr,*level_label=nullptr,*status=nullptr,*apply_control=nullptr;
  int applied=-1;
  std::uint32_t commits=0;
  struct OwnedImage {
    std::vector<std::uint8_t> pixels;
    lv_image_dsc_t dsc{};
  };
  std::vector<std::unique_ptr<OwnedImage>> images;
  void clear_images() noexcept{
    for(auto& img:images)lv_image_cache_drop(&img->dsc);
    images.clear();
  }
  OwnedImage* decode_image(const std::string& b64){
#if LV_USE_LODEPNG
    std::vector<std::uint8_t> png;
    std::size_t decoded_size=0;
    if(!decode_base64(b64,&png,decoded_size)||decoded_size>max_image_png_bytes)return nullptr;
    unsigned iw=0,ih=0;
    if(!check_png_header(png,iw,ih))return nullptr;
    unsigned pw=0,ph=0;
    lv_draw_buf_t* decoded=nullptr;
    const unsigned err=lodepng_decode32(reinterpret_cast<unsigned char**>(&decoded),&pw,&ph,png.data(),png.size());
    if(err||!decoded||!decoded->data||!decoded->data_size||pw!=iw||ph!=ih){
      if(decoded)lv_draw_buf_destroy(decoded);
      return nullptr;
    }
    std::unique_ptr<OwnedImage> owned(new(std::nothrow) OwnedImage());
    if(!owned){lv_draw_buf_destroy(decoded);return nullptr;}
    owned->pixels.assign(decoded->data,decoded->data+decoded->data_size);
    const std::size_t px_count=static_cast<std::size_t>(pw)*static_cast<std::size_t>(ph);
    if(owned->pixels.size()>=px_count*4){
      auto* argb=reinterpret_cast<lv_color32_t*>(owned->pixels.data());
      for(std::size_t i=0;i<px_count;i++){
        const std::uint8_t b=argb[i].blue;
        argb[i].blue=argb[i].red;
        argb[i].red=b;
      }
    }
    owned->dsc.header=decoded->header;
    owned->dsc.data=owned->pixels.data();
    owned->dsc.data_size=static_cast<std::uint32_t>(owned->pixels.size());
    lv_draw_buf_destroy(decoded);
    auto* ptr=owned.get();
    images.push_back(std::move(owned));
    return ptr;
#else
    (void)b64;
    return nullptr;
#endif
  }
  void build_image(lv_obj_t* parent,const Row& f,int max_w,int x,int y,bool positioned){
    const int w=std::clamp(std::atoi(f[2].c_str()),1,static_cast<int>(max_image_dim));
    const int h=std::clamp(std::atoi(f[3].c_str()),1,static_cast<int>(max_image_dim));
    if(OwnedImage* owned=decode_image(f[4])){
      auto* img=lv_image_create(parent);
      lv_obj_remove_flag(img,LV_OBJ_FLAG_CLICKABLE);
      if(positioned)lv_obj_set_pos(img,x,y);
      lv_image_set_src(img,&owned->dsc);
      lv_obj_set_size(img,w,h);
      if(static_cast<std::uint32_t>(w)!=owned->dsc.header.w||
        static_cast<std::uint32_t>(h)!=owned->dsc.header.h){
        lv_image_set_inner_align(img,LV_IMAGE_ALIGN_STRETCH);
      }
      return;
    }
    auto* fb=label(parent,f[1],positioned?x:0,positioned?y:0,theme.muted);
    lv_label_set_long_mode(fb,LV_LABEL_LONG_DOT);
    if(positioned)lv_obj_set_width(fb,max_w);
    else lv_obj_set_style_max_width(fb,lv_pct(100),0);
  }
  void replace(bool enable){
    if(press){pending_render=true;pending_ready=enable;ready=false;}
    else {ready=enable;render();}
  }
static lv_color_t color(unsigned v){return lv_color_hex(v);}
static lv_obj_t* label(lv_obj_t* p,const std::string& s,int x,int y,unsigned c,const lv_font_t* font=LV_FONT_DEFAULT){
  auto* o=lv_label_create(p);lv_label_set_text(o,s.c_str());lv_obj_set_pos(o,x,y);
  lv_obj_set_style_text_color(o,color(c),0);lv_obj_set_style_text_font(o,font,0);return o;
}
static lv_obj_t* box(lv_obj_t* p,int x,int y,int w,int h,unsigned c,int radius){
  auto* o=lv_obj_create(p);lv_obj_remove_style_all(o);lv_obj_set_pos(o,x,y);lv_obj_set_size(o,w,h);
  lv_obj_set_style_bg_color(o,color(c),0);lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);lv_obj_set_style_radius(o,radius,0);return o;
}
bool editorial() const noexcept {return theme.type==TypeScale::Editorial;}
const lv_font_t* title_font() const noexcept {
  return editorial()||compact()?medium_font():large_font();
}
const lv_font_t* content_font(const std::string& size) const noexcept {
  return size=="2"?(editorial()?medium_font():large_font()):
    size=="1"&&!editorial()?medium_font():LV_FONT_DEFAULT;
}
void focus_ring(lv_obj_t* o) const {
  if(!editorial())return;
  lv_obj_set_style_outline_color(o,color(theme.accent),LV_STATE_FOCUS_KEY);
  lv_obj_set_style_outline_width(o,2,LV_STATE_FOCUS_KEY);
  lv_obj_set_style_outline_pad(o,2,LV_STATE_FOCUS_KEY);
}
void style_control(lv_obj_t* o) const {
  lv_obj_set_style_bg_color(o,color(theme.accent),LV_PART_INDICATOR);
  lv_obj_set_style_bg_color(o,color(theme.accent),LV_PART_KNOB);
  if(editorial())lv_obj_set_style_bg_color(o,color(theme.inactive),LV_PART_MAIN);
  focus_ring(o);
}
void plot(lv_obj_t* chart,const Row& f) const {
  lv_obj_set_style_bg_opa(chart,LV_OPA_TRANSP,0);lv_obj_set_style_border_width(chart,0,0);
  lv_obj_set_style_pad_all(chart,0,0);lv_chart_set_div_line_count(chart,0,0);
  // LVGL 9.4's line renderer assumes at least two points.
  const bool trace=theme.history_style==HistoryStyle::Line&&f.size()>3;
  lv_chart_set_type(chart,trace?LV_CHART_TYPE_LINE:LV_CHART_TYPE_BAR);
  lv_chart_set_point_count(chart,static_cast<uint32_t>(f.size()-2));
  if(trace){
    lv_obj_set_style_width(chart,0,LV_PART_INDICATOR);
    lv_obj_set_style_height(chart,0,LV_PART_INDICATOR);
    lv_obj_set_style_line_width(chart,2,LV_PART_ITEMS);
  }
  lv_chart_set_range(chart,LV_CHART_AXIS_PRIMARY_Y,0,100);
  auto* series=lv_chart_add_series(chart,color(theme.history),LV_CHART_AXIS_PRIMARY_Y);
  for(size_t j=2;j<f.size();j++)lv_chart_set_next_value(chart,series,std::atoi(f[j].c_str()));
}
static void on_surface_delete(lv_event_t* e) noexcept{
  auto& self=*static_cast<Impl*>(lv_event_get_user_data(e));
  self.clear_images();
  self.screen=self.scroll_surface=self.control=self.level_label=self.status=self.apply_control=nullptr;
  self.phase=Phase::Idle;
}
static void on_level(lv_event_t* e){
  auto& self=*static_cast<Impl*>(lv_event_get_user_data(e));
  if(!self.control||self.ignore_edit||self.current_level.empty())return;
  auto it=self.levels.find(self.current_level);
  if(it==self.levels.end())return;
  auto& s=it->second;s.value=lv_slider_get_value(self.control);s.touched=true;
  if(self.level_label)lv_label_set_text(self.level_label,(std::to_string(s.value)+"%").c_str());
}
static void on_apply(lv_event_t* e){
  auto& self=*static_cast<Impl*>(lv_event_get_user_data(e));
  if(!self.ready||!self.control||self.current_level.empty())return;
  self.applied=lv_slider_get_value(self.control);
  if(self.commits<std::numeric_limits<std::uint32_t>::max())++self.commits;
  if(self.status)lv_label_set_text(self.status,("APPLIED "+std::to_string(self.applied)+"%").c_str());
  if(self.owner.callback_)self.owner.callback_(self.owner.context_,
    {self.owner.generation_,self.document,self.current_level,"apply_level",self.applied});
}
// Composed documents use LVGL flex containers instead of fixed desktop rows.
static void flex(lv_obj_t* o,bool row,int gap){
  lv_obj_set_layout(o,LV_LAYOUT_FLEX);
  lv_obj_set_flex_flow(o,row?LV_FLEX_FLOW_ROW:LV_FLEX_FLOW_COLUMN);
  lv_obj_set_flex_align(o,LV_FLEX_ALIGN_START,LV_FLEX_ALIGN_START,LV_FLEX_ALIGN_START);
  lv_obj_set_style_pad_row(o,gap,0);lv_obj_set_style_pad_column(o,gap,0);
}
static void child_width(lv_obj_t* o,bool row){
  lv_obj_set_width(o,row?0:lv_pct(100));
  if(row)lv_obj_set_flex_grow(o,1);
}
static lv_obj_t* plain(lv_obj_t* p){
  auto* o=lv_obj_create(p);lv_obj_remove_style_all(o);
  lv_obj_remove_flag(o,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_remove_flag(o,LV_OBJ_FLAG_CLICKABLE);
  return o;
}
static void text_width(lv_obj_t* o,int width){
  lv_obj_set_width(o,width);lv_label_set_long_mode(o,LV_LABEL_LONG_DOT);
}
static void badge_colors(const Theme& theme,const std::string& tone,unsigned& bg,unsigned& fg) noexcept{
  if(tone=="success"){bg=0x1f5c3a;fg=0xd6f5e3;}
  else if(tone=="info"){bg=0x224b70;fg=0xdfedff;}
  else if(tone=="warning"){bg=0x6b4f15;fg=0xfef3c7;}
  else if(tone=="danger"){bg=0x7a2424;fg=0xfee2e2;}
  else {bg=theme.inactive;fg=theme.text;}
}
static void style_badge(lv_obj_t* o,unsigned bg,int max_w){
  lv_obj_set_style_bg_color(o,color(bg),0);
  lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
  lv_obj_set_style_radius(o,LV_RADIUS_CIRCLE,0);
  lv_obj_set_style_pad_hor(o,10,0);
  lv_obj_set_style_pad_ver(o,3,0);
  lv_obj_set_style_max_width(o,max_w,0);
  lv_label_set_long_mode(o,LV_LABEL_LONG_DOT);
}
lv_obj_t* build_tag(lv_obj_t* parent,const std::string& text,const std::string& size,
                    const std::string& tone,int max_w) const{
  unsigned bg=0,fg=0;badge_colors(theme,tone,bg,fg);
  auto* o=label(parent,text,0,0,fg);
  style_badge(o,bg,max_w);
  const int vertical=size=="sm"?2:size=="lg"?5:3;
  lv_obj_set_style_pad_hor(o,size=="sm"?6:size=="lg"?14:10,0);
  lv_obj_set_style_pad_ver(o,vertical,0);
  // Flex-grow can narrow pills in a TagBlock. Keep one line so a long
  // label ellipsizes instead of changing the row height.
  lv_obj_set_height(o,lv_font_get_line_height(LV_FONT_DEFAULT)+2*vertical);
  return o;
}
void build_tag_block(lv_obj_t* o,const Row& f) const{
  flex(o,true,4);
  for(std::size_t i=2;i<f.size();i++){
    auto* tag=build_tag(o,f[i],f[1],"neutral",lv_pct(100));
    child_width(tag,true);
  }
}
void build_callout(lv_obj_t* o,const Row& f,bool fixed_row=false) const{
  unsigned bg=0,fg=0;badge_colors(theme,f[2]=="error"?"danger":f[2],bg,fg);
  lv_obj_set_style_bg_color(o,color(bg),0);
  lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
  lv_obj_set_style_radius(o,theme.card_radius,0);
  lv_obj_set_style_pad_all(o,9,0);
  flex(o,false,3);
  auto* title=label(o,f[1],0,0,fg,medium_font());
  child_width(title,false);lv_label_set_long_mode(title,LV_LABEL_LONG_WRAP);
  auto* body=label(o,f[3],0,0,fg);
  child_width(body,false);lv_label_set_long_mode(body,LV_LABEL_LONG_WRAP);
  if(fixed_row){
    // Reserve one title line and two body lines in the fixed flat row.
    // Composed layouts still wrap freely and scroll.
    lv_obj_set_height(title,lv_font_get_line_height(medium_font()));
    lv_obj_set_height(body,2*lv_font_get_line_height(LV_FONT_DEFAULT));
    lv_label_set_long_mode(title,LV_LABEL_LONG_DOT);
    lv_label_set_long_mode(body,LV_LABEL_LONG_DOT);
  }
}
void build_code(lv_obj_t* o,const Row& f) const{
  lv_obj_set_style_bg_color(o,color(theme.card),0);
  lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
  lv_obj_set_style_radius(o,theme.card_radius,0);
  lv_obj_set_style_pad_all(o,9,0);
  flex(o,false,6);
  auto* language=label(o,f[1],0,0,theme.muted);
  child_width(language,false);lv_label_set_long_mode(language,LV_LABEL_LONG_DOT);
  std::string decoded;
  bool nonblank=false;
  for(std::size_t i=2;i<f.size();i++){
    if(i>2)decoded+='\n';
    code_line(f[i],&decoded,nonblank); // checked before installing the tree
  }
  auto* code=label(o,decoded,0,0,theme.text,code_font());
  lv_obj_set_style_text_line_space(code,3,0);
  child_width(code,false);lv_label_set_long_mode(code,LV_LABEL_LONG_WRAP);
}
void build_progress_bar(lv_obj_t* o,const Row& f,int x,int y,int w) const{
  const double val=std::strtod(f[2].c_str(),nullptr);
  const double max_val=std::strtod(f[3].c_str(),nullptr);
  const double ratio=max_val>0.0?std::clamp(val/max_val,0.0,1.0):0.0;
  const int permille=static_cast<int>(std::lround(ratio*1000.0));
  auto* bar=lv_bar_create(o);lv_obj_remove_flag(bar,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_set_pos(bar,x,y);lv_obj_set_size(bar,w,8);
  lv_bar_set_range(bar,0,1000);lv_bar_set_value(bar,permille,LV_ANIM_OFF);
  lv_obj_set_style_bg_color(bar,color(theme.inactive),LV_PART_MAIN);
  lv_obj_set_style_bg_opa(bar,LV_OPA_COVER,LV_PART_MAIN);
  lv_obj_set_style_bg_color(bar,color(theme.accent),LV_PART_INDICATOR);
  lv_obj_set_style_bg_opa(bar,LV_OPA_COVER,LV_PART_INDICATOR);
  lv_obj_set_style_radius(bar,4,LV_PART_MAIN);
  lv_obj_set_style_radius(bar,4,LV_PART_INDICATOR);
}
void composed(lv_obj_t* screen,bool has_groups,int scroll_y){
  const auto small=compact();
  const int margin=small?10:22,top=small?54:76,bottom=small?8:10;
  auto* viewport=plain(screen);scroll_surface=viewport;
  lv_obj_set_pos(viewport,margin,top);lv_obj_set_size(viewport,view.width-2*margin,view.height-top-bottom);
  lv_obj_add_flag(viewport,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_scroll_dir(viewport,LV_DIR_VER);
  lv_obj_set_scrollbar_mode(viewport,LV_SCROLLBAR_MODE_AUTO);
  flex(viewport,false,small?6:0);
  std::vector<std::pair<lv_obj_t*,bool>> parents{{viewport,false}};
  for(size_t i=has_groups?1:0;i<current.size();i++){
    const auto& f=current[i];if(f.empty())continue;
    auto [p,row]=parents.back();
    if(f[0]=="GROUP"&&f.size()==5&&parents.size()<8){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,LV_SIZE_CONTENT);
      const bool child_row=f[2]=="row"&&(!small||view.width>=300);
      const int gap=std::clamp(std::atoi(f[3].c_str()),0,24);
      if(f[1]=="Card"){
        lv_obj_set_style_pad_all(o,9,0);
        if(f[4]!="ghost"){
          lv_obj_set_style_bg_color(o,color(theme.card),0);
          lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
        }
        if(f[4]=="outline"){
          lv_obj_set_style_border_color(o,color(theme.border),0);
          lv_obj_set_style_border_width(o,1,0);
        }
        lv_obj_set_style_radius(o,theme.card_radius,0);
      }
      flex(o,child_row,gap);parents.emplace_back(o,child_row);
    }else if(f[0]=="CLOSE"&&parents.size()>1){
      parents.pop_back();
    }else if(f[0]=="TEXT"&&f.size()==3){
      const auto* font=content_font(f[2]);
      auto* o=label(p,f[1],0,0,theme.text,font);child_width(o,row);lv_label_set_long_mode(o,LV_LABEL_LONG_WRAP);
    }else if(f[0]=="DIVIDER"&&f.size()==1){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,1);
      lv_obj_set_style_bg_color(o,color(theme.border),0);
      lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
    }else if(f[0]=="BADGE"&&f.size()==3){
      unsigned bg=0,fg=0;badge_colors(theme,f[2],bg,fg);
      auto* o=label(p,f[1],0,0,fg);
      style_badge(o,bg,lv_pct(100));
    }else if(f[0]=="TAG"&&f.size()==4){
      build_tag(p,f[1],f[2],f[3],lv_pct(100));
    }else if(f[0]=="TAGS"||f[0]=="CALLOUT"||f[0]=="CODE"){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,LV_SIZE_CONTENT);
      if(f[0]=="TAGS")build_tag_block(o,f);
      else if(f[0]=="CALLOUT")build_callout(o,f);
      else build_code(o,f);
    }else if(f[0]=="PROGRESS"&&f.size()==4){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,36);
      const double val=std::strtod(f[2].c_str(),nullptr);
      const double max_val=std::strtod(f[3].c_str(),nullptr);
      const int pct=max_val>0.0?static_cast<int>(std::lround(std::clamp(val/max_val,0.0,1.0)*100.0)):0;
      auto* title=label(o,f[1],0,1,theme.label);text_width(title,lv_pct(75));
      auto* pct_lbl=label(o,std::to_string(pct)+"%",0,0,theme.muted);
      lv_obj_align(pct_lbl,LV_ALIGN_TOP_RIGHT,0,1);
      build_progress_bar(o,f,0,22,lv_pct(100));
    }else if(f[0]=="IMAGE"&&f.size()==5){
      build_image(p,f,view.width,0,0,false);
    }else if(f[0]=="READOUT"&&f.size()==4){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,46);
      auto* title=label(o,f[1],0,1,theme.muted);text_width(title,lv_pct(100));
      auto* val=label(o,f[2]+f[3],0,18,theme.text,medium_font());text_width(val,lv_pct(100));
    }else if(f[0]=="LEVEL"&&f.size()==4&&!control){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,48);
      current_level=f[1];const int initial=std::clamp(std::atoi(f[3].c_str()),0,100);
      auto [iter,inserted]=levels.try_emplace(current_level,LevelState{initial,false});
      if(!inserted&&!iter->second.touched)iter->second.value=initial;
      auto* title=label(o,f[2],2,2,theme.label);text_width(title,lv_pct(75));
      level_label=label(o,std::to_string(iter->second.value)+"%",0,0,theme.accent);
      lv_obj_align(level_label,LV_ALIGN_TOP_RIGHT,-3,2);
      control=lv_slider_create(o);lv_obj_set_size(control,lv_pct(93),9);
      lv_obj_align(control,LV_ALIGN_BOTTOM_MID,0,-10);
      lv_slider_set_range(control,0,100);lv_slider_set_value(control,iter->second.value,LV_ANIM_OFF);
      style_control(control);
      lv_obj_add_event_cb(control,on_level,LV_EVENT_VALUE_CHANGED,this);
    }else if(f[0]=="HISTORY"&&f.size()>2){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,58);
      auto* title=label(o,f[1],2,1,theme.label);text_width(title,lv_pct(100));
      auto* chart=lv_chart_create(o);lv_obj_set_pos(chart,0,19);lv_obj_set_size(chart,lv_pct(100),36);
      plot(chart,f);
    }else if((f[0]=="APPLY"||f[0]=="INERT")&&f.size()==2){
      const bool is_apply=f[0]=="APPLY"&&!apply_control;
      const bool active=is_apply&&ready;
      auto* o=lv_button_create(p);child_width(o,row);lv_obj_set_height(o,34);
      lv_obj_set_style_bg_color(o,color(active?theme.accent:theme.inactive),0);
      lv_obj_set_style_pad_hor(o,8,0);
      auto* txt=label(o,is_apply&&!ready?(failed?"Apply locked":"Waiting for stream"):f[1],0,0,active?theme.on_accent:theme.label);
      focus_ring(o);
      text_width(txt,lv_pct(100));lv_obj_set_style_text_align(txt,LV_TEXT_ALIGN_CENTER,0);
      lv_obj_center(txt);if(!active)lv_obj_add_state(o,LV_STATE_DISABLED);
      if(is_apply){apply_control=o;lv_obj_add_event_cb(o,on_apply,LV_EVENT_CLICKED,this);}
    }
  }
  if(scroll_y>0){lv_obj_update_layout(screen);lv_obj_scroll_to_y(viewport,scroll_y,LV_ANIM_OFF);}
}
// Geometry uses actual widgets (including nesting and scroll offset), never a
// fixture-specific set of coordinates. The WASM host exposes these indices.
int hitCoordinate(int k) const noexcept {
  if(k<0||k>4)return -1;
  auto* obj=k<=2?control:apply_control;
  if(!obj)return -1;
  lv_area_t a;lv_obj_get_coords(obj,&a);
  const int x=(a.x1+a.x2)/2, y=(a.y1+a.y2)/2;
  const auto* display=lv_obj_get_display(screen);
  if(!display||x<0||x>=lv_display_get_horizontal_resolution(display)||y<0||y>=lv_display_get_vertical_resolution(display))return -1;
  for(auto* parent=lv_obj_get_parent(obj);parent;parent=lv_obj_get_parent(parent)){
    lv_area_t clip;lv_obj_get_content_coords(parent,&clip);
    if(x<clip.x1||x>clip.x2||y<clip.y1||y>clip.y2)return -1;
  }
  switch(k){case 0:return a.x1;case 1:return a.x2;case 2:return y;case 3:return x;default:return y;}
}
void render(bool theme_only=false){
  if(mono()){
    lv_obj_clean(screen);clear_images();lv_obj_remove_flag(screen,LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_style_bg_color(screen,color(0x000000),0);
    const auto& heading=current.empty()?std::string("SPECTRE"):mono_content.heading;
    const auto& status_text=failed?std::string("STREAM FAILED"):current.empty()?std::string("WAITING"):mono_content.status;
    const auto& value=current.empty()?std::string("--"):mono_content.value;
    label(screen,heading,mono_margin,2,0xffffff);
    box(screen,mono_margin,19,mono_width-2*mono_margin,1,0xffffff,0);
    label(screen,status_text,mono_margin,23,0xffffff);
    label(screen,value,mono_margin,42,0xffffff,medium_font());
    lv_obj_update_layout(screen);
    return;
  }
  const auto scroll_y=keep_scroll&&scroll_surface?lv_obj_get_scroll_y(scroll_surface):0;
  const auto small=compact();
  ignore_edit=false;keep_scroll=true;
  lv_obj_clean(screen);clear_images();lv_obj_remove_flag(screen,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_style_bg_color(screen,color(theme.surface),0);
  scroll_surface=control=level_label=status=apply_control=nullptr;current_level.clear();
  const std::string status_text=failed?"STREAM FAILED":applied>=0?"APPLIED "+std::to_string(applied)+"%":
    ready?"STREAM COMPLETE":"RECEIVING OPENUI";
  if(small){
    label(screen,"SPECTRE",10,8,theme.accent);
    status=label(screen,status_text,76,8,failed?theme.failure:theme.status);
    text_width(status,view.width-86);
    auto* heading=label(screen,banner,10,27,theme.heading,title_font());
    text_width(heading,view.width-20);
  }else{
    label(screen,editorial()?"SPECTRE / OPENUI":"SPECTRE / OPENUI ON LVGL",22,15,theme.accent);
    status=label(screen,status_text,305,15,failed?theme.failure:theme.status);
    auto* heading=label(screen,banner,21,editorial()?41:36,theme.heading,title_font());text_width(heading,438);
  }
  const bool has_groups=!current.empty()&&!current[0].empty()&&current[0][0]=="COMPOSE";
  if(small||has_groups){
    composed(screen,has_groups,small||theme_only?scroll_y:0);lv_obj_update_layout(screen);return;
  }
  int y=77;
  for(const auto& f:current){
    if(f[0]=="READOUT"&&f.size()==4&&y+54<H){
      auto* o=box(screen,22,y,436,49,theme.card,theme.card_radius);
      label(o,f[1],13,16,theme.muted);label(o,f[2]+f[3],324,editorial()?14:7,theme.text,editorial()?medium_font():large_font()); y+=57;
    }else if(f[0]=="LEVEL"&&f.size()==4&&!control&&y+64<H){
      auto* o=box(screen,22,y,436,60,theme.card,theme.card_radius);
      current_level=f[1];int initial=std::atoi(f[3].c_str());
      auto [iter,inserted]=levels.try_emplace(current_level,LevelState{initial,false});
      if(!inserted&&!iter->second.touched) iter->second.value=initial;
      label(o,f[2],14,7,theme.label);level_label=label(o,std::to_string(iter->second.value)+"%",378,7,theme.accent);
      control=lv_slider_create(o);lv_obj_set_pos(control,17,34);lv_obj_set_size(control,400,9);
      lv_slider_set_range(control,0,100);lv_slider_set_value(control,iter->second.value,LV_ANIM_OFF);
      style_control(control);
      lv_obj_add_event_cb(control,on_level,LV_EVENT_VALUE_CHANGED,this);y+=68;
    }else if(f[0]=="HISTORY"&&f.size()>2&&y+78<H){
      auto* o=box(screen,22,y,436,74,theme.card,theme.card_radius);
      label(o,f[1],14,6,theme.label);
      auto* chart=lv_chart_create(o);lv_obj_set_pos(chart,14,24);lv_obj_set_size(chart,408,42);
      plot(chart,f);
      y+=82;
    }else if(f[0]=="APPLY"&&f.size()==2&&y+34<H){
      auto* o=lv_button_create(screen);lv_obj_set_pos(o,22,y);lv_obj_set_size(o,436,34);
      lv_obj_set_style_bg_color(o,color(ready?theme.accent:theme.inactive),0);
      auto* txt=label(o,failed?"Apply locked":ready?f[1]:"Waiting for stream",0,0,ready?theme.on_accent:theme.label);
      focus_ring(o);lv_obj_center(txt);if(!ready)lv_obj_add_state(o,LV_STATE_DISABLED);
      apply_control=o;lv_obj_add_event_cb(o,on_apply,LV_EVENT_CLICKED,this);y+=41;
    }else if(f[0]=="DIVIDER"&&f.size()==1&&y+8<H){
      box(screen,22,y+4,436,1,theme.border,0);
      y+=12;
    }else if(f[0]=="BADGE"&&f.size()==3&&y+26<H){
      unsigned bg=0,fg=0;badge_colors(theme,f[2],bg,fg);
      auto* o=label(screen,f[1],22,y+2,fg);
      style_badge(o,bg,436);
      y+=30;
    }else if((f[0]=="TAG"||f[0]=="TAGS")&&y+34<=H){
      if(f[0]=="TAG"){
        auto* tag=build_tag(screen,f[1],f[2],f[3],436);lv_obj_set_pos(tag,22,y+2);
      }else{
        auto* o=plain(screen);lv_obj_set_pos(o,22,y+2);lv_obj_set_size(o,436,LV_SIZE_CONTENT);
        build_tag_block(o,f);
      }
      y+=34;
    }else if(f[0]=="CALLOUT"&&y+76<=H){
      auto* o=plain(screen);lv_obj_set_pos(o,22,y);lv_obj_set_size(o,436,LV_SIZE_CONTENT);
      build_callout(o,f,true);y+=76;
    }else if(f[0]=="CODE"&&y+42+18*static_cast<int>(f.size()-2)<=H){
      auto* o=plain(screen);lv_obj_set_pos(o,22,y);lv_obj_set_size(o,436,LV_SIZE_CONTENT);
      build_code(o,f);y+=42+18*static_cast<int>(f.size()-2);
    }else if(f[0]=="PROGRESS"&&f.size()==4&&y+44<H){
      auto* o=box(screen,22,y,436,40,theme.card,theme.card_radius);
      const double val=std::strtod(f[2].c_str(),nullptr);
      const double max_val=std::strtod(f[3].c_str(),nullptr);
      const int pct=max_val>0.0?static_cast<int>(std::lround(std::clamp(val/max_val,0.0,1.0)*100.0)):0;
      auto* title=label(o,f[1],14,5,theme.label);text_width(title,350);
      auto* pct_lbl=label(o,std::to_string(pct)+"%",0,0,theme.muted);
      lv_obj_align(pct_lbl,LV_ALIGN_TOP_RIGHT,-14,5);
      build_progress_bar(o,f,14,25,408);
      y+=48;
    }else if(f[0]=="IMAGE"&&f.size()==5){
      const int ih=std::atoi(f[3].c_str());
      if(y+ih<=H){
        build_image(screen,f,436,22,y,true);
        y+=ih+8;
      }
    }
  }
  lv_obj_update_layout(screen);
}

};

Panel::~Panel(){detach();}
Result Panel::attach(lv_obj_t* parent){return attach(parent,{});}
Result Panel::attach(lv_obj_t* parent,Viewport viewport){
  if(impl_&&impl_->screen)return {Error::AlreadyAttached,"Panel already attached"};
  if(impl_)detach();
  if(!parent)return {Error::NotAttached,"Expected a valid LVGL parent"};
  lv_obj_update_layout(parent);
  const bool is_mono=viewport.width==mono_width&&viewport.height==mono_height;
  if((!is_mono&&(viewport.width<200||viewport.height<180||viewport.width>1024||viewport.height>1024))||
    viewport.width>lv_obj_get_content_width(parent)||viewport.height>lv_obj_get_content_height(parent))
    return {Error::InvalidViewport,"Viewport must be 128x64 or 200–1024 × 180–1024, and fit the LVGL parent"};
  auto* impl=new(std::nothrow) Impl(*this);
  if(!impl)return {Error::Allocation,"Could not allocate Panel"};
  impl->screen=lv_obj_create(parent);
  if(!impl->screen){delete impl;return {Error::Allocation,"Could not create LVGL surface"};}
  lv_obj_remove_style_all(impl->screen);
  impl->view=viewport;
  lv_obj_set_size(impl->screen,viewport.width,viewport.height);
  lv_obj_set_pos(impl->screen,0,0);
  lv_obj_set_style_bg_opa(impl->screen,LV_OPA_COVER,0);
  lv_obj_remove_flag(impl->screen,LV_OBJ_FLAG_CLICKABLE);
  impl_=impl;
  lv_obj_add_event_cb(impl->screen,Impl::on_surface_delete,LV_EVENT_DELETE,impl);
  impl_->render();
  return {};
}
void Panel::detach() noexcept{
  if(!impl_)return;
  if(impl_->screen)lv_obj_delete(impl_->screen);
  delete impl_;impl_=nullptr;
}
Result Panel::set_theme(Theme theme){
  if(!impl_||!impl_->screen)return {Error::NotAttached,"Attach before choosing a theme"};
  const auto rgb=theme.surface|theme.card|theme.border|theme.heading|theme.text|theme.muted|
    theme.label|theme.status|theme.failure|theme.accent|theme.on_accent|theme.history|theme.inactive;
  if(rgb>0xffffff||theme.card_radius>24||
    (theme.type!=TypeScale::Classic&&theme.type!=TypeScale::Editorial)||
    (theme.history_style!=HistoryStyle::Bars&&theme.history_style!=HistoryStyle::Line))
    return {Error::InvalidTheme,"Expected RGB24 colors, supported type/chart style and radius 0–24"};
  auto& i=*impl_;
  i.theme=theme;
  if(i.press)i.pending_theme=true;
  else i.render(true);
  return {};
}
void Panel::on_action(ActionCallback callback,void* context) noexcept{callback_=callback;context_=context;}
Result Panel::begin(std::string_view id,Start mode,Generation& token){
  if(!impl_||!impl_->screen)return {Error::NotAttached,"Attach before beginning a stream"};
  if(!identity(id))return {Error::InvalidIdentity,"Document ID must be stable ASCII [A-Za-z0-9._:-] (1–64 bytes)"};
  auto& i=*impl_;
  if(mode==Start::Retry&&(i.phase!=Phase::Interrupted||i.document!=id))
    return {Error::WrongRetry,"Retry requires the same interrupted document"};
  if(mode==Start::Fresh)i.levels.clear();
  if(generation_==std::numeric_limits<Generation>::max())return {Error::Limit,"Generation space exhausted"};
  token=++generation_;
  i.document.assign(id.data(),id.size());
  i.phase=Phase::Receiving;i.failed=false;i.ignore_edit=i.press;
  i.applied=-1;i.commits=0;i.keep_scroll=false;
  i.banner="Waiting for OpenUI";i.current.clear();i.replace(false);
  return {};
}
Result Panel::submit(Generation token,FrameV1 frame){
  if(!impl_||!impl_->screen)return {Error::NotAttached,"Attach before beginning a stream"};
  if(!token||token!=generation_)return {Error::StaleGeneration,"Snapshot does not belong to this generation"};
  auto& i=*impl_;
  if(i.phase!=Phase::Receiving)return {Error::StreamClosed,"Stream is not receiving"};
  CheckedFrame next;
  auto result=parse(frame,next);
  if(result&&i.levels.size()>=32&&!next.control.empty()&&!i.levels.count(next.control))
    result={Error::Limit,"Too many distinct Level IDs in this document"};
  MonoText mono_content;
  if(result&&i.mono())result=mono_text(next,mono_content);
  if(!result){interrupt(token);return result;}
  if(i.mono())i.mono_content=std::move(mono_content);
  i.banner=std::move(next.banner);i.current=std::move(next.rows);
  if(next.final)i.phase=Phase::Ready;
  i.replace(next.final);
  return {};
}
Result Panel::replace_read_only(std::string_view id,FrameV1 frame,Generation& token){
  if(!impl_||!impl_->screen)return {Error::NotAttached,"Attach before replacing a layout"};
  if(!identity(id))return {Error::InvalidIdentity,"Document ID must be stable ASCII [A-Za-z0-9._:-] (1–64 bytes)"};
  auto& i=*impl_;
  if(i.press||i.phase==Phase::Receiving)return {Error::Busy,"An input gesture or stream is still active"};
  CheckedFrame next;
  auto r=parse(frame,next);
  if(!r)return r;
  if(!next.final)return {Error::NotFinal,"A layout replacement requires END|1"};
  if(!next.control.empty())return {Error::NotReadOnly,"A layout replacement cannot contain Level or Apply"};
  MonoText mono_content;
  if(i.mono()){
    r=mono_text(next,mono_content);
    if(!r)return r;
  }
  if(generation_==std::numeric_limits<Generation>::max())return {Error::Limit,"Generation space exhausted"};
  token=++generation_;
  i.document.assign(id.data(),id.size());
  i.levels.clear();
  i.applied=-1;i.commits=0;i.keep_scroll=false;i.failed=false;i.phase=Phase::Ready;
  if(i.mono())i.mono_content=std::move(mono_content);
  i.banner=std::move(next.banner);i.current=std::move(next.rows);
  i.replace(true);
  return {};
}
Result Panel::interrupt(Generation token){
  if(!impl_||!impl_->screen)return {Error::NotAttached,"Attach before interrupting"};
  if(!token||token!=generation_)return {Error::StaleGeneration,"Interrupt does not belong to this generation"};
  auto& i=*impl_;
  if(i.phase==Phase::Interrupted)return {};
  if(i.phase!=Phase::Receiving)return {Error::StreamClosed,"Stream is not receiving"};
  i.phase=Phase::Interrupted;i.failed=true;i.replace(false);
  return {};
}
void Panel::pointer_active(bool down){
  if(!impl_||!impl_->screen)return;
  auto& i=*impl_;i.press=down;
  if(!down&&(i.pending_render||i.pending_theme)){
    const bool theme_only=!i.pending_render;
    if(i.pending_render)i.ready=i.pending_ready;
    i.pending_render=i.pending_theme=false;i.render(theme_only);
  }
}
State Panel::state() const noexcept{
  if(!impl_||!impl_->screen)return {};
  const auto& i=*impl_;
  State s;
  s.phase=i.phase==Phase::Ready&&!i.ready?Phase::Receiving:i.phase;
  s.level=i.control?lv_slider_get_value(i.control):-1;
  s.applied=i.applied;s.commits=i.commits;
  const auto it=i.levels.find(i.current_level);s.touched=it!=i.levels.end()&&it->second.touched;
  for(int k=0;k<5;k++)s.geometry[k]=i.hitCoordinate(k);
  return s;
}
} // namespace spectre
