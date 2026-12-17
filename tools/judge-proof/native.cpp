// Proof-only host. It uses the installed public target, not any Desk or firmware glue.
#include <spectre/panel.hpp>
#include <lvgl.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <locale>
#include <string>
#include <vector>
using namespace spectre;
namespace {
std::array<uint16_t,width*height> pixels{};
alignas(64) std::array<uint16_t,width*24> draw{};
lv_indev_t* pointer=nullptr;
lv_indev_state_t pressed=LV_INDEV_STATE_RELEASED;
lv_point_t coordinates{};
unsigned events=0;
std::vector<double> timings;
void tick(lv_display_t* d){lv_tick_inc(17);lv_timer_handler();lv_refr_now(d);}
void clear(){pixels.fill(0);}
void click(Panel& panel,int x,int y){
  if(x<0||y<0)return;
  coordinates={x,y};
  panel.pointer_active(true);
  pressed=LV_INDEV_STATE_PRESSED;
  lv_indev_read(pointer);
  pressed=LV_INDEV_STATE_RELEASED;
  lv_indev_read(pointer);
  panel.pointer_active(false);
}
lv_obj_t* scrollable(lv_obj_t* o){
  if(lv_obj_has_flag(o,LV_OBJ_FLAG_SCROLLABLE)&&lv_obj_get_scroll_bottom(o)>0)return o;
  for(uint32_t i=0;i<lv_obj_get_child_count(o);++i){
    if(auto* child=scrollable(lv_obj_get_child(o,i)))return child;
  }
  return nullptr;
}
lv_obj_t* first_disabled_button(lv_obj_t* o){
  if(lv_obj_check_type(o,&lv_button_class)&&lv_obj_has_state(o,LV_STATE_DISABLED))return o;
  for(uint32_t i=0;i<lv_obj_get_child_count(o);++i){
    if(auto* child=first_disabled_button(lv_obj_get_child(o,i)))return child;
  }
  return nullptr;
}
void tree(lv_obj_t* o,unsigned depth){
  const char* type="container";
  if(lv_obj_check_type(o,&lv_label_class))type="label";
  else if(lv_obj_check_type(o,&lv_button_class))type="button";
  else if(lv_obj_check_type(o,&lv_slider_class))type="slider";
  else if(lv_obj_check_type(o,&lv_chart_class))type="chart";
  lv_area_t area{};
  lv_obj_get_coords(o,&area);
  std::cout<<"NODE "<<depth<<' '<<type<<' '<<area.x1<<' '<<area.y1<<' '<<area.x2<<' '<<area.y2
    <<' '<<lv_obj_has_state(o,LV_STATE_DISABLED)<<' '<<lv_obj_get_child_count(o);
  if(lv_obj_check_type(o,&lv_label_class))
    std::cout<<' '<<std::quoted(lv_label_get_text(o));
  else if(lv_obj_check_type(o,&lv_slider_class))std::cout<<' '<<lv_slider_get_value(o);
  else if(lv_obj_check_type(o,&lv_chart_class)){
    const uint16_t count=lv_chart_get_point_count(o);
    std::cout<<' '<<count;
    lv_chart_series_t* series=nullptr;
    while((series=lv_chart_get_series_next(o,series))){
      const auto values=lv_chart_get_y_array(o,series);
      std::cout<<" SERIES";for(uint16_t i=0;i<count;i++)std::cout<<' '<<values[i];
    }
  }
  std::cout<<'\n';
  for(uint32_t i=0;i<lv_obj_get_child_count(o);i++)tree(lv_obj_get_child(o,i),depth+1);
}
}
int main(int argc,char** argv){
  if(argc>2||(argc==2&&std::string(argv[1])!="--compact"))return 4;
  const auto view=argc==2?Viewport{240,240}:Viewport{};
  std::cout.imbue(std::locale::classic());lv_init();
  auto* d=lv_display_create(view.width,view.height);
  if(!d)return 1;
  lv_display_set_color_format(d,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(d,draw.data(),nullptr,draw.size()*sizeof(uint16_t),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(d,[](lv_display_t* d,const lv_area_t* area,uint8_t* data){
    auto* source=reinterpret_cast<const uint16_t*>(data);
    for(int y=area->y1;y<=area->y2;y++)
      for(int x=area->x1;x<=area->x2;x++)pixels[y*lv_display_get_horizontal_resolution(d)+x]=*source++;
    lv_display_flush_ready(d);
  });
  pointer=lv_indev_create();lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);lv_indev_set_display(pointer,d);
  lv_indev_set_read_cb(pointer,[](lv_indev_t*,lv_indev_data_t* data){ data->point=coordinates;data->state=pressed;});
  Panel panel;auto* root=lv_display_get_screen_active(d);
  if(!panel.attach(root,view))return 2;
  panel.on_action([](void*,const Action&){++events;});
  Generation generation=0;std::string line,frame;
  while(std::getline(std::cin,line)){
    if(line=="START"||line=="RETRY"){
      frame.clear();
      const auto result=panel.begin("judge-proof",line=="RETRY"?Start::Retry:Start::Fresh,generation);
      if(!result){std::cout<<"ERROR "<<int(result.code)<<' '<<result.detail<<'\n';continue;}
      if(line=="START"){timings.clear();events=0;clear();}
      continue;
    }
    if(line=="INTERRUPT"){
      frame.clear();const auto result=panel.interrupt(generation);
      if(!result)std::cout<<"ERROR "<<int(result.code)<<' '<<result.detail<<'\n';
      continue;
    }
    if(line=="CLICK_DISABLED"){
      tick(d);
      auto* button=first_disabled_button(root);
      if(!button){std::cout<<"ERROR no disabled native button\n";continue;}
      lv_area_t area{};lv_obj_get_coords(button,&area);
      click(panel,(area.x1+area.x2)/2,(area.y1+area.y2)/2);
      continue;
    }
    if(line=="CLICK"||line=="SET70"){
      const auto g=panel.state().geometry;
      if(line=="CLICK")click(panel,g[3],g[4]);
      else click(panel,g[0]+(g[1]-g[0])*7/10,g[2]);
      continue;
    }
    if(line=="SCROLL_END"){
      tick(d);
      if(auto* viewport=scrollable(root))lv_obj_scroll_to_y(viewport,lv_obj_get_scroll_bottom(viewport),LV_ANIM_OFF);
      else {std::cout<<"ERROR no scrollable content\n";continue;}
      tick(d);continue;
    }
    if(line=="REPORT"){
      tick(d);
      const auto s=panel.state();
      std::cout<<"STATE "<<int(s.phase)<<' '<<s.level<<' '<<s.applied<<' '<<events<<'\n';
      tree(root,0);
      uint64_t rgb=1469598103934665603ULL;
      for(int i=0;i<view.width*view.height;++i){rgb^=pixels[i];rgb*=1099511628211ULL;}
      std::cout<<"RGB565 "<<std::hex<<rgb<<std::dec<<'\n';
      std::cout<<"SAMPLES";for(auto us:timings)std::cout<<' '<<std::fixed<<std::setprecision(2)<<us;
      std::cout<<"\nEND_REPORT\n";
      continue;
    }
    if(line.rfind("BEGIN|",0)==0)frame.clear();
    if(frame.size()+line.size()+1>max_frame_bytes){std::cout<<"ERROR frame overflow\n";return 3;}
    frame+=line+'\n';
    if(line=="END|0"||line=="END|1"){
      const auto start=std::chrono::steady_clock::now();
      const auto result=panel.submit(generation,{frame});tick(d);
      if(!result)std::cout<<"ERROR "<<int(result.code)<<' '<<result.detail<<'\n';
      timings.push_back(std::chrono::duration<double,std::micro>(std::chrono::steady_clock::now()-start).count());
      frame.clear();
    }
  }
  panel.detach();lv_indev_delete(pointer);lv_display_delete(d);lv_deinit();
}
