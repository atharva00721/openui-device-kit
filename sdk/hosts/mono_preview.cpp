#include <spectre/panel.hpp>
#include "lvgl.h"
#include <algorithm>
#include <array>
#include <cstdio>
#include <cstring>
#include <string_view>

namespace {
constexpr auto w=spectre::mono_width,h=spectre::mono_height;
constexpr std::size_t palette_bytes=8, stride=w/8, pixels=stride*h;
alignas(64) std::array<std::uint8_t,palette_bytes+pixels> slab{};
std::array<std::uint8_t,pixels> bitmap{};
bool complete=false;

void flush(lv_display_t* display,const lv_area_t* area,std::uint8_t* bytes){
  if(area->x1==0&&area->y1==0&&area->x2==w-1&&area->y2==h-1){
    // LVGL I1 has two 4-byte palette entries plus horizontal, MSB-first bits.
    std::memcpy(bitmap.data(),bytes+palette_bytes,pixels);
    complete=true;
  }
  lv_display_flush_ready(display);
}

bool save_ppm(const char* path){
  auto* out=std::fopen(path,"wb");
  if(!out)return false;
  bool ok=std::fprintf(out,"P6\n%d %d\n255\n",w,h)>0;
  std::array<unsigned char,w*3> row{};
  for(int y=0;y<h&&ok;++y){
    for(int x=0;x<w;++x){
      const bool lit=bitmap[y*stride+x/8]&(0x80u>>(x%8));
      auto* p=row.data()+3*x;
      std::fill_n(p,3,lit?255:0);
    }
    ok=std::fwrite(row.data(),1,row.size(),out)==row.size();
  }
  return std::fclose(out)==0&&ok;
}
}

int main(int argc,char** argv){
  if(argc!=2){std::fputs("Usage: panel-mono <output.ppm> < complete-frame.v1\n",stderr);return 2;}
#if !LV_DRAW_SW_SUPPORT_I1
  std::fputs("OLED preview requires LV_DRAW_SW_SUPPORT_I1 in the LVGL build\n",stderr);
  return 2;
#endif
  std::array<char,spectre::max_frame_bytes+1> frame{};
  const auto n=std::fread(frame.data(),1,frame.size(),stdin);
  if(std::ferror(stdin)||n==0||n>spectre::max_frame_bytes){
    std::fputs("Expected a complete Frame V1 of 1–8192 bytes\n",stderr);return 2;
  }
  lv_init();
  auto* display=lv_display_create(w,h);
  if(!display)return 2;
  lv_display_set_color_format(display,LV_COLOR_FORMAT_I1);
  if(lv_draw_buf_width_to_stride(w,LV_COLOR_FORMAT_I1)!=stride){
    std::fputs("Unsupported LVGL I1 stride for the 128x64 profile\n",stderr);
    lv_display_delete(display);return 2;
  }
  lv_display_set_buffers(display,slab.data(),nullptr,slab.size(),LV_DISPLAY_RENDER_MODE_FULL);
  lv_display_set_flush_cb(display,flush);
  spectre::Panel panel;
  auto result=panel.attach(lv_display_get_screen_active(display),{w,h});
  spectre::Generation token=0;
  if(result)result=panel.replace_read_only("oled-preview",{std::string_view(frame.data(),n)},token);
  bool ok=false;
  if(!result){
    if(result.line)std::fprintf(stderr,"OLED preview rejected at frame line %u: %s\n",result.line,result.detail);
    else std::fprintf(stderr,"OLED preview rejected: %s\n",result.detail);
  }else{
    lv_tick_inc(50);
    lv_refr_now(display);
    ok=complete&&save_ppm(argv[1]);
    if(!ok)std::fputs("Unable to render or write the 128x64 I1 preview\n",stderr);
  }
  panel.detach();
  lv_display_delete(display);
  return ok?0:2;
}

