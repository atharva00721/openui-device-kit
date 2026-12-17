#include "usb_ingress.hpp"
#include "lvgl.h"
#include <array>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <string_view>
#include <algorithm>

using namespace spectre;
using namespace spectre::bench;

#define CHECK(...) do { if(!(__VA_ARGS__)){std::fprintf(stderr,"At %d: %s\n",__LINE__,#__VA_ARGS__);std::abort();} }while(0)
constexpr auto w=width,h=height;
static std::array<std::uint16_t,w*10> slab{};
static std::array<std::uint16_t,w*h> pixels{};
static Panel panel;
static lv_indev_t* pointer=nullptr;
static std::uint32_t paints=0, actions=0;
static int x=0,y=0;static bool pressed=false;
static std::uint64_t now=900;
static std::string frame(int initial,bool final,std::string_view id="flow"){
  std::string s="BEGIN|Reference bench\nREADOUT|Visible temperature|20| C\n";
  s+="LEVEL|"+std::string(id)+"|Target|"+std::to_string(initial)+"\n";
  s+="HISTORY|Recent|25|20|33|48|60|70|80|75|63|57|43|51|45|57|62|72|85|78\n";
  s+="APPLY|Commit local test\nEND|";s+=final?"1\n":"0\n";return s;
}
static std::string crc32(std::string_view data){
  std::uint32_t n=0xffffffffu;
  for(unsigned char v:data){
    n^=v;for(int i=0;i<8;i++)n=(n>>1)^((n&1)?0xedb88320u:0);
  }
  char o[9];std::snprintf(o,sizeof(o),"%08x",n^0xffffffffu);return o;
}
static std::string hex(std::string_view input){
  const char* digits="0123456789abcdef";
  std::string result;
  for(unsigned char c:input){result+=digits[c>>4];result+=digits[c&15];}
  return result;
}
static bool ack(SerialV1& device,std::string_view line,std::string_view wanted){
  const auto response=device.line(line,++now);
  if(response.view()==wanted)return true;
  std::fprintf(stderr,"Expected %.*sGot %.*s\n",static_cast<int>(wanted.size()),wanted.data(),
               static_cast<int>(response.size),response.text.data());
  return false;
}
static std::string push(SerialV1& d,std::string_view msg,const std::string& token,bool corrupt=false){
  CHECK(ack(d,"FRAME|"+token+"|"+std::to_string(msg.size())+"|"+(corrupt?"00000000":crc32(msg)),"OK|FRAME|"+token+"\n"));
  for(size_t offset=0;offset<msg.size();){
    const auto chunk=msg.substr(offset,SerialV1::max_chunk);
    CHECK(ack(d,"DATA|"+token+"|"+std::to_string(offset)+"|"+hex(chunk),
                    "OK|DATA|"+std::to_string(offset+chunk.size())+"\n"));
    offset+=chunk.size();
  }
  return std::string(d.line("END|"+token,++now).view());
}
static std::string start(SerialV1& d,std::string_view request){
  const auto r=d.line(request,++now);const auto a=r.view();
  CHECK(a.substr(0,9)=="OK|START|");
  return std::string(a.substr(9,a.size()-10));
}
int main(){
  lv_init();
  auto* display=lv_display_create(w,h);
  lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display,slab.data(),nullptr,slab.size()*2,LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display,[](lv_display_t* d,const lv_area_t* a,std::uint8_t* data){
    auto* rgb=reinterpret_cast<const std::uint16_t*>(data);
    CHECK(a->x1>=0&&a->y1>=0&&a->x2<w&&a->y2<h);
    for(int y0=a->y1;y0<=a->y2;y0++)for(int x0=a->x1;x0<=a->x2;x0++)pixels[y0*w+x0]=*rgb++;
    ++paints;lv_display_flush_ready(d);
  });
  pointer=lv_indev_create();lv_indev_set_display(pointer,display);lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);
  lv_indev_set_read_cb(pointer,[](lv_indev_t*,lv_indev_data_t* d){
    d->point.x=x;d->point.y=y;d->state=pressed?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
  });
  CHECK(panel.attach(lv_display_get_screen_active(display)));
  panel.on_action([](void*,const Action&){++actions;});
  Host hst{
    nullptr,
    [](void*){return Counters{paints,200000,190000};},
    [](void*,int a,int b,bool down){
      x=a;y=b;pressed=down;if(down)panel.pointer_active(true);
      lv_indev_read(pointer);if(!down)panel.pointer_active(false);
    },
    [](void*){pressed=false;lv_indev_reset(pointer,nullptr);lv_indev_read(pointer);panel.pointer_active(false);},
    [](void*){return Metrics{123456,92345,3456};}
  };
  SerialV1 device(panel,hst,0x42);
  CHECK(ack(device,"CAPS","CAPS|atomic-readonly-v1\n"));
  CHECK(ack(device,"METRICS","METRICS|123456|92345|3456\n"));
  CHECK(ack(device,"HELLO\r","HELLO|SPECTRE|1|480|360|esp32s3-headless\n"));
  const auto a=start(device,"START|bench|fresh");
  CHECK(std::stoull(a)==(0x42ULL<<32)+1);
  CHECK(push(device,frame(42,false),a)=="OK|END|"+a+"\n");
  auto s=panel.state();CHECK(s.phase==Phase::Receiving&&s.level==42);
  auto click=[&](const std::string& tok,int xx,int yy){
    for(auto value:{"1","0"})CHECK(ack(device,"TOUCH|"+tok+"|"+std::to_string(xx)+"|"+std::to_string(yy)+"|"+value,
      "OK|TOUCH|"+tok+"\n"));
  };
  const auto gx=s.geometry[0]+(s.geometry[1]-s.geometry[0])*70/100;
  click(a,gx,s.geometry[2]);const auto edit=panel.state().level;
  CHECK(edit>=68&&edit<=72&&panel.state().touched);
  click(a,s.geometry[3],s.geometry[4]);CHECK(actions==0);
  // Lost partial frame: transfer only its header then time out.
  CHECK(ack(device,"FRAME|"+a+"|9|00000000","OK|FRAME|"+a+"\n"));
  now+=SerialV1::timeout_ms;device.tick(now);
  CHECK(panel.state().phase==Phase::Interrupted&&panel.state().level==edit&&actions==0);
  CHECK(ack(device,"END|"+a,"ERR|END|closed\n"));
  const auto b=start(device,"START|bench|retry");
  CHECK(b!=a);
  CHECK(ack(device,"DATA|"+a+"|0|ab","ERR|DATA|stale\n"));
  CHECK(ack(device,"FAIL|"+a,"ERR|FAIL|stale\n"));
  CHECK(push(device,frame(15,true),b)=="OK|END|"+b+"\n");
  s=panel.state();CHECK(s.phase==Phase::Ready&&s.level==edit&&actions==0);
  // A new frame cannot appear after a completed generation.
  CHECK(ack(device,"FRAME|"+b+"|12|00000000","ERR|FRAME|closed\n"));
  click(b,s.geometry[3],s.geometry[4]);CHECK(actions==1);
  // Disconnect while a completed Apply is pressed must not synthesize a click.
  const auto coords=std::to_string(s.geometry[3])+"|"+std::to_string(s.geometry[4]);
  CHECK(ack(device,"TOUCH|"+b+"|"+coords+"|1","OK|TOUCH|"+b+"\n"));
  device.disconnected();CHECK(actions==1);
  CHECK(ack(device,"TOUCH|"+b+"|"+coords+"|0","OK|TOUCH|"+b+"\n"));CHECK(actions==1);
  const auto c=start(device,"START|bench|fresh");
  CHECK(push(device,frame(23,true),c,true)=="ERR|END|checksum-or-size\n");
  CHECK(panel.state().phase==Phase::Interrupted&&actions==1);
  const auto d=start(device,"START|bench|retry");
  CHECK(ack(device,"FRAME|"+d+"|8193|00000000","ERR|FRAME|bad-frame\n"));
  CHECK(panel.state().phase==Phase::Interrupted);
  const auto e=start(device,"START|bench|retry");
  CHECK(ack(device,"FRAME|"+e+"|80|00000000","OK|FRAME|"+e+"\n"));
  CHECK(ack(device,"DATA|"+e+"|1|abab","ERR|DATA|bad-chunk\n"));
  CHECK(panel.state().phase==Phase::Interrupted);
  const auto f=start(device,"START|bench|retry");
  CHECK(push(device,frame(18,true,"fresh-id"),f)=="OK|END|"+f+"\n");
  CHECK(panel.state().level==18&&!panel.state().touched);
  lv_tick_inc(50);lv_timer_handler();lv_refr_now(display);CHECK(paints>0);
  const auto g=start(device,"START|bench|fresh");
  CHECK(ack(device,"PING|"+g,"OK|PING|"+g+"\n"));
  CHECK(ack(device,std::string(385,'a'),"ERR|?|line-limit\n"));
  CHECK(panel.state().phase==Phase::Interrupted);
  struct Wire {
    std::string sent;
    bool short_write=false;
  } wire;
  UsbIngress ingress(device,[](void* data,std::string_view line){
    auto& w=*static_cast<Wire*>(data);
    if(w.short_write){w.sent.append(line.substr(0,3));w.short_write=false;return false;}
    w.sent.append(line);return true;
  },&wire);
  auto feed=[&](std::string_view bytes){ingress.feed(bytes,++now);};
  const auto k=start(device,"START|bench|fresh");
  CHECK(push(device,frame(42,false),k)=="OK|END|"+k+"\n");
  feed("HEL");CHECK(wire.sent.empty());
  feed("LO\r\n");CHECK(wire.sent=="HELLO|SPECTRE|1|480|360|esp32s3-headless\n");
  wire.sent.clear();
  CHECK(ack(device,"FRAME|"+k+"|80|00000000","OK|FRAME|"+k+"\n"));
  feed("DATA|"+k+"|0|6162");CHECK(wire.sent.empty());
  now+=UsbIngress::line_timeout_ms;ingress.tick(now);
  CHECK(panel.state().phase==Phase::Interrupted&&actions==1);
  feed("HELLO\nHELLO\n");
  CHECK(wire.sent=="ERR|?|line-timeout\nHELLO|SPECTRE|1|480|360|esp32s3-headless\n");

  wire.sent.clear();
  const auto l=start(device,"START|bench|retry");
  feed(std::string(UsbIngress::line_timeout_ms,'X')+"HELLO\nHELLO\n");
  CHECK(wire.sent=="ERR|?|line-limit\nHELLO|SPECTRE|1|480|360|esp32s3-headless\n");
  CHECK(panel.state().phase==Phase::Interrupted&&actions==1);
  CHECK(device.generation()==std::stoull(l));

  wire.sent.clear();
  const auto q=start(device,"START|bench|retry");
  wire.short_write=true;
  feed("FRAME|"+q+"|80|00000000\nSTA");
  CHECK(wire.sent=="OK|"&&panel.state().phase==Phase::Interrupted&&actions==1);
  feed("TE\nHELLO\n");
  CHECK(wire.sent=="OK|\nERR|?|line-resync\nHELLO|SPECTRE|1|480|360|esp32s3-headless\n");
  wire.sent.clear();

  const auto u=start(device,"START|bench|retry");
  CHECK(push(device,frame(40,true),u)=="OK|END|"+u+"\n");
  s=panel.state();
  auto link_click="TOUCH|"+u+"|"+std::to_string(s.geometry[3])+"|"+std::to_string(s.geometry[4]);
  feed(link_click+"|1\n");CHECK(pressed&&actions==1);
  feed(link_click+"|0");CHECK(pressed&&actions==1);
  ingress.disconnected();CHECK(!pressed&&panel.state().phase==Phase::Ready&&actions==1);
  wire.sent.clear();
  feed("\nHELLO\n");
  CHECK(wire.sent=="\nHELLO|SPECTRE|1|480|360|esp32s3-headless\n");
  feed(link_click+"|1\n"+link_click+"|0\n");
  CHECK(actions==2);
  std::puts("PASS production USB ingress: split commands, idle quarantine, oversized line, short TX and canceled pointer on disconnect.");
  auto repaint=[&](){lv_tick_inc(50);lv_timer_handler();lv_refr_now(display);};
  const std::string known="BEGIN|Desk temperature\nREADOUT|ROOM|21| C\nEND|1\n";
  const std::string changed="BEGIN|Studio temperature\nREADOUT|ROOM|32| C\nEND|1\n";
  const auto initial_hold=start(device,"START|layout-a|hold");
  CHECK(push(device,known,initial_hold)=="OK|END|"+initial_hold+"\n");
  repaint();const auto last_good=pixels;
  CHECK(panel.state().phase==Phase::Ready&&actions==2);
  const auto preserves=[&](){
    repaint();
    const auto state=panel.state();
    CHECK(last_good==pixels&&state.phase==Phase::Ready&&state.level==-1&&state.commits==0&&actions==2);
  };
  CHECK(ack(device,"START|bad id|hold","ERR|START|bad-id\n"));
  const auto checking=start(device,"START|layout-b|hold");
  CHECK(checking!=initial_hold);
  CHECK(ack(device,"START|not-now|fresh","ERR|START|busy\n"));
  CHECK(ack(device,"START|not-now|hold","ERR|START|busy\n"));
  CHECK(ack(device,"TOUCH|"+checking+"|10|10|1","ERR|TOUCH|busy\n"));
  CHECK(ack(device,"END|"+initial_hold,"ERR|END|stale\n"));
  preserves();
  CHECK(ack(device,"FRAME|"+checking+"|"+std::to_string(changed.size())+"|"+crc32(changed),
    "OK|FRAME|"+checking+"\n"));
  CHECK(ack(device,"DATA|"+checking+"|0|"+hex(std::string_view(changed).substr(0,6)),"OK|DATA|6\n"));
  preserves();
  ingress.disconnected();
  CHECK(ack(device,"END|"+checking,"ERR|END|closed\n"));
  preserves();
  const auto timed=start(device,"START|layout-b|hold");
  now+=SerialV1::timeout_ms;device.tick(now);preserves();
  CHECK(ack(device,"END|"+timed,"ERR|END|closed\n"));
  const auto failed=start(device,"START|layout-b|hold");
  CHECK(ack(device,"FAIL|"+failed,"OK|FAIL|"+failed+"\n"));
  preserves();
  const auto bad_crc=start(device,"START|layout-b|hold");
  CHECK(push(device,changed,bad_crc,true)=="ERR|END|checksum-or-size\n");
  preserves();
  const auto invalid=start(device,"START|layout-b|hold");
  CHECK(push(device,"BEGIN|New\nNOPE|broken\nEND|1\n",invalid)=="ERR|END|invalid-snapshot\n");
  preserves();
  const auto partial=start(device,"START|layout-b|hold");
  CHECK(push(device,"BEGIN|New\nREADOUT|TEMP|18| C\nEND|0\n",partial)=="ERR|END|not-final\n");
  preserves();
  const auto interactive=start(device,"START|layout-b|hold");
  CHECK(push(device,frame(23,true),interactive)=="ERR|END|not-readonly\n");
  preserves();
  const auto final_hold=start(device,"START|layout-b|hold");
  CHECK(push(device,changed,final_hold)=="OK|END|"+final_hold+"\n");
  repaint();
  CHECK(last_good!=pixels&&panel.state().phase==Phase::Ready&&panel.state().level==-1&&actions==2);
  std::puts("PASS atomic read-only layout: exact last-good pixels through pending, drop, timeout, explicit failure, bad CRC, invalid, partial and interactive input; valid replacement without reboot.");
  panel.detach();lv_indev_delete(pointer);lv_display_delete(display);
  std::puts("PASS real LVGL USB-protocol host: bounded frames, idle timeout, CRC rejection, stale token, cancel, same-ID retry and gated Apply.");
}
