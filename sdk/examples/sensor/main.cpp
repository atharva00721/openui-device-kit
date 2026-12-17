#include <spectre/panel.hpp>
#include "lvgl.h"
#include <array>
#include <cstdio>
#include <cstdint>
#include <iostream>

namespace {
constexpr auto w=spectre::width,h=spectre::height;
std::array<std::uint16_t,w*h> rgb565;
alignas(64) std::array<std::uint16_t,w*20> buffer;
unsigned paints=0;

void flush(lv_display_t* display,const lv_area_t* area,uint8_t* data){
  const auto* color=reinterpret_cast<const std::uint16_t*>(data);
  for(int y=area->y1;y<=area->y2;y++)
    for(int x=area->x1;x<=area->x2;x++)rgb565[y*w+x]=*color++;
  ++paints;
  lv_display_flush_ready(display);
}

bool image(const char* path){
  auto* file=std::fopen(path,"wb");
  if(!file)return false;
  std::fprintf(file,"P6\n%d %d\n255\n",w,h);
  bool okay=true;
  for(auto color:rgb565){
    const unsigned char pixel[]={
      static_cast<unsigned char>(((color>>11)&31)*255/31),
      static_cast<unsigned char>(((color>>5)&63)*255/63),
      static_cast<unsigned char>((color&31)*255/31)
    };
    if(std::fwrite(pixel,1,sizeof pixel,file)!=sizeof pixel){okay=false;break;}
  }
  return std::fclose(file)==0&&okay;
}
}

int main(int argc,char** argv){
  const char* path=argc>1?argv[1]:"sensor.ppm";
  lv_init();
  auto* display=lv_display_create(w,h);
  if(!display)return 1;
  lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display,buffer.data(),nullptr,buffer.size()*sizeof(std::uint16_t),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display,flush);
  spectre::Panel p;
  auto result=p.attach(lv_display_get_screen_active(display));
  auto require=[&](spectre::Result r){
    if(r)return true;
    std::cerr<<r.detail<<" (record "<<r.line<<")\n";
    return false;
  };
  spectre::Generation token=0;
  if(!require(result)||!require(p.begin("sensor-bench",spectre::Start::Fresh,token))||!require(p.submit(token,{R"frame(BEGIN|PUMP BENCH
COMPOSE
GROUP|Stack|column|8|
TEXT|Read-only pressure test|2
GROUP|Card|row|8|outline
READOUT|Inlet|86.5| kPa
READOUT|Outlet|104.2| kPa
CLOSE
GROUP|Card|column|8|
HISTORY|Pressure variation (scaled)|45|47|60|54|50|52
CLOSE
TEXT|Source: simulated test fixture|0
CLOSE
END|1
)frame"})))return 2;
  lv_tick_inc(40);lv_timer_handler();lv_refr_now(display);
  const bool succeeded=paints>0&&p.state().phase==spectre::Phase::Ready&&p.state().commits==0&&image(path);
  p.detach();lv_display_delete(display);
  if(!succeeded)return 3;
  std::cout<<"Spectre "<<spectre::version_major<<'.'<<spectre::version_minor<<'.'<<spectre::version_patch
           <<": native pump bench rendered to "<<path<<'\n';
}
