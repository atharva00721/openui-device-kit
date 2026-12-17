#include "lvgl.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fcntl.h>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <thread>
#include <unistd.h>
#include <vector>

constexpr int W=480,H=360;
alignas(64) static uint16_t draw_buffer[W*24], frame[W*H];
static bool repaint=false,press=false,ready=false,pending_render=false,pending_ready=false,failed=false;
static int mx=0,my=0;
static const char* output=".build/frame.ppm";
static std::string banner="Waiting for OpenUI";
static std::vector<std::vector<std::string>> next, current;
struct LevelState {int value; bool touched;};
static std::map<std::string,LevelState> levels;
static std::string current_level;
static lv_obj_t *control=nullptr,*level_label=nullptr,*status=nullptr,*apply_control=nullptr;
static int applied=-1, commits=0;
static lv_color_t color(unsigned v){return lv_color_hex(v);}
static void flush(lv_display_t* d,const lv_area_t* a,uint8_t* pixels){
  auto p=reinterpret_cast<const uint16_t*>(pixels);
  for(int y=a->y1;y<=a->y2;y++) for(int x=a->x1;x<=a->x2;x++) frame[y*W+x]=*p++;
  repaint=true;
  lv_display_flush_ready(d);
}
static void mouse(lv_indev_t*,lv_indev_data_t* data){
  data->point.x=mx;data->point.y=my;data->state=press?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
}
static void snapshot(){
  std::string tmp=std::string(output)+".tmp";
  FILE* f=fopen(tmp.c_str(),"wb"); if(!f) return;
  fprintf(f,"P6\n%d %d\n255\n",W,H);
  static std::array<uint8_t,W*H*3> rgb;
  for(size_t i=0;i<W*H;i++){
    auto v=frame[i];rgb[3*i]=((v>>11)&31)*255/31;rgb[3*i+1]=((v>>5)&63)*255/63;rgb[3*i+2]=(v&31)*255/31;
  }
  auto count=fwrite(rgb.data(),1,rgb.size(),f); int rc=fclose(f);
  if(count==rgb.size()&&!rc) rename(tmp.c_str(),output);
}
static lv_obj_t* label(lv_obj_t* p,const std::string& s,int x,int y,unsigned c=0xeaf2f8,const lv_font_t* font=LV_FONT_DEFAULT){
  auto* o=lv_label_create(p);lv_label_set_text(o,s.c_str());lv_obj_set_pos(o,x,y);
  lv_obj_set_style_text_color(o,color(c),0);lv_obj_set_style_text_font(o,font,0);return o;
}
static lv_obj_t* box(lv_obj_t* p,int x,int y,int w,int h,unsigned c,int radius){
  auto* o=lv_obj_create(p);lv_obj_remove_style_all(o);lv_obj_set_pos(o,x,y);lv_obj_set_size(o,w,h);
  lv_obj_set_style_bg_color(o,color(c),0);lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);lv_obj_set_style_radius(o,radius,0);return o;
}
static void on_level(lv_event_t*){
  if(!control || current_level.empty())return;
  auto& s=levels.at(current_level);s.value=lv_slider_get_value(control);s.touched=true;
  if(level_label)lv_label_set_text(level_label,(std::to_string(s.value)+"%").c_str());
}
static void on_apply(lv_event_t*){
  if(!ready||!control||current_level.empty())return;
  applied=lv_slider_get_value(control);++commits;
  if(status)lv_label_set_text(status,("SIMULATOR SET TO "+std::to_string(applied)+"%").c_str());
  std::cout<<"APPLIED "<<applied<<"\n"<<std::flush;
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
static void composed(lv_obj_t* screen){
  auto* viewport=plain(screen);lv_obj_set_pos(viewport,22,76);lv_obj_set_size(viewport,436,H-86);
  lv_obj_add_flag(viewport,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_scroll_dir(viewport,LV_DIR_VER);
  lv_obj_set_scrollbar_mode(viewport,LV_SCROLLBAR_MODE_AUTO);
  flex(viewport,false,0);
  std::vector<std::pair<lv_obj_t*,bool>> parents{{viewport,false}};
  for(size_t i=1;i<current.size();i++){
    const auto& f=current[i];if(f.empty())continue;
    auto [p,row]=parents.back();
    if(f[0]=="GROUP"&&f.size()==5&&parents.size()<8){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,LV_SIZE_CONTENT);
      const bool child_row=f[2]=="row";
      const int gap=std::clamp(std::atoi(f[3].c_str()),0,24);
      if(f[1]=="Card"){
        lv_obj_set_style_pad_all(o,9,0);
        if(f[4]!="ghost"){
          lv_obj_set_style_bg_color(o,color(0x1c2837),0);
          lv_obj_set_style_bg_opa(o,LV_OPA_COVER,0);
        }
        if(f[4]=="outline"){
          lv_obj_set_style_border_color(o,color(0x344659),0);
          lv_obj_set_style_border_width(o,1,0);
        }
        lv_obj_set_style_radius(o,10,0);
      }
      flex(o,child_row,gap);parents.emplace_back(o,child_row);
    }else if(f[0]=="CLOSE"&&parents.size()>1){
      parents.pop_back();
    }else if(f[0]=="TEXT"&&f.size()==3){
      const auto* font=f[2]=="2"?&lv_font_montserrat_28:f[2]=="1"?&lv_font_montserrat_18:LV_FONT_DEFAULT;
      auto* o=label(p,f[1],0,0,0xeaf2f8,font);child_width(o,row);lv_label_set_long_mode(o,LV_LABEL_LONG_WRAP);
    }else if(f[0]=="READOUT"&&f.size()==4){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,46);
      auto* title=label(o,f[1],0,1,0x9eb2c6);text_width(title,lv_pct(100));
      auto* val=label(o,f[2]+f[3],0,18,0xeaf2f8,&lv_font_montserrat_18);text_width(val,lv_pct(100));
    }else if(f[0]=="LEVEL"&&f.size()==4&&!control){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,48);
      current_level=f[1];const int initial=std::clamp(std::atoi(f[3].c_str()),0,100);
      auto [iter,inserted]=levels.try_emplace(current_level,LevelState{initial,false});
      if(!inserted&&!iter->second.touched)iter->second.value=initial;
      auto* title=label(o,f[2],2,2,0xa8bdd1);text_width(title,lv_pct(75));
      level_label=label(o,std::to_string(iter->second.value)+"%",0,0,0x7deac7);
      lv_obj_align(level_label,LV_ALIGN_TOP_RIGHT,-3,2);
      control=lv_slider_create(o);lv_obj_set_size(control,lv_pct(93),9);
      lv_obj_align(control,LV_ALIGN_BOTTOM_MID,0,-10);
      lv_slider_set_range(control,0,100);lv_slider_set_value(control,iter->second.value,LV_ANIM_OFF);
      lv_obj_set_style_bg_color(control,color(0x7deac7),LV_PART_INDICATOR);
      lv_obj_set_style_bg_color(control,color(0x7deac7),LV_PART_KNOB);
      lv_obj_add_event_cb(control,on_level,LV_EVENT_VALUE_CHANGED,nullptr);
    }else if(f[0]=="HISTORY"&&f.size()>2){
      auto* o=plain(p);child_width(o,row);lv_obj_set_height(o,58);
      auto* title=label(o,f[1],2,1,0xa8bdd1);text_width(title,lv_pct(100));
      auto* chart=lv_chart_create(o);lv_obj_set_pos(chart,0,19);lv_obj_set_size(chart,lv_pct(100),36);
      lv_obj_set_style_bg_opa(chart,LV_OPA_TRANSP,0);lv_obj_set_style_border_width(chart,0,0);
      lv_obj_set_style_pad_all(chart,0,0);lv_chart_set_div_line_count(chart,0,0);
      lv_chart_set_type(chart,LV_CHART_TYPE_BAR);lv_chart_set_point_count(chart,(uint32_t)f.size()-2);
      lv_chart_set_range(chart,LV_CHART_AXIS_PRIMARY_Y,0,100);
      auto* series=lv_chart_add_series(chart,color(0x7deac7),LV_CHART_AXIS_PRIMARY_Y);
      for(size_t j=2;j<f.size();j++)lv_chart_set_next_value(chart,series,std::clamp(std::atoi(f[j].c_str()),0,100));
    }else if((f[0]=="APPLY"||f[0]=="INERT")&&f.size()==2){
      const bool is_apply=f[0]=="APPLY"&&!apply_control;
      const bool active=is_apply&&ready;
      auto* o=lv_button_create(p);child_width(o,row);lv_obj_set_height(o,34);
      lv_obj_set_style_bg_color(o,color(active?0x7deac7:0x2c3c4d),0);
      lv_obj_set_style_pad_hor(o,8,0);
      auto* txt=label(o,is_apply&&!ready?(failed?"Apply locked":"Waiting for stream"):f[1],0,0,active?0x101723:0xa8bdd1);
      text_width(txt,lv_pct(100));lv_obj_set_style_text_align(txt,LV_TEXT_ALIGN_CENTER,0);
      lv_obj_center(txt);if(!active)lv_obj_add_state(o,LV_STATE_DISABLED);
      if(is_apply){apply_control=o;lv_obj_add_event_cb(o,on_apply,LV_EVENT_CLICKED,nullptr);}
    }
  }
}
// Geometry uses actual widgets (including nesting and scroll offset), never a
// fixture-specific set of coordinates. The WASM host exposes these indices.
static int hitCoordinate(int k){
  if(k<0||k>4)return -1;
  auto* obj=k<=2?control:apply_control;
  if(!obj)return -1;
  lv_area_t a;lv_obj_get_coords(obj,&a);
  const int x=(a.x1+a.x2)/2, y=(a.y1+a.y2)/2;
  if(x<0||x>=W||y<0||y>=H)return -1;
  for(auto* parent=lv_obj_get_parent(obj);parent;parent=lv_obj_get_parent(parent)){
    lv_area_t clip;lv_obj_get_content_coords(parent,&clip);
    if(x<clip.x1||x>clip.x2||y<clip.y1||y>clip.y2)return -1;
  }
  switch(k){case 0:return a.x1;case 1:return a.x2;case 2:return y;case 3:return x;default:return y;}
}
static void render(){
  auto* screen=lv_screen_active(); lv_obj_clean(screen);lv_obj_remove_flag(screen,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_style_bg_color(screen,color(0x101723),0);
  control=level_label=status=apply_control=nullptr;current_level.clear();
  label(screen,"SPECTRE / OPENUI ON LVGL",22,15,0x7deac7);
  status=label(screen,failed?"STREAM FAILED":ready?"STREAM COMPLETE":"RECEIVING OPENUI",305,15,failed?0xff9a84:0x92a4b8);
  auto* heading=label(screen,banner,21,36,0xecf4fb,&lv_font_montserrat_28);text_width(heading,438);
  if(!current.empty()&&!current[0].empty()&&current[0][0]=="COMPOSE"){
    composed(screen);lv_obj_update_layout(screen);return;
  }
  int y=77;
  for(const auto& f:current){
    if(f[0]=="READOUT"&&f.size()==4&&y+54<H){
      auto* o=box(screen,22,y,436,49,0x1c2837,10);
      label(o,f[1],13,16,0x9eb2c6);label(o,f[2]+f[3],324,7,0xeaf2f8,&lv_font_montserrat_28); y+=57;
    }else if(f[0]=="LEVEL"&&f.size()==4&&!control&&y+64<H){
      auto* o=box(screen,22,y,436,60,0x1c2837,10);
      current_level=f[1];int initial=std::atoi(f[3].c_str());
      auto [iter,inserted]=levels.try_emplace(current_level,LevelState{initial,false});
      if(!inserted&&!iter->second.touched) iter->second.value=initial;
      label(o,f[2],14,7,0xa8bdd1);level_label=label(o,std::to_string(iter->second.value)+"%",378,7,0x7deac7);
      control=lv_slider_create(o);lv_obj_set_pos(control,17,34);lv_obj_set_size(control,400,9);
      lv_slider_set_range(control,0,100);lv_slider_set_value(control,iter->second.value,LV_ANIM_OFF);
      lv_obj_set_style_bg_color(control,color(0x7deac7),LV_PART_INDICATOR);
      lv_obj_set_style_bg_color(control,color(0x7deac7),LV_PART_KNOB);
      lv_obj_add_event_cb(control,on_level,LV_EVENT_VALUE_CHANGED,nullptr);y+=68;
    }else if(f[0]=="HISTORY"&&f.size()>2&&y+78<H){
      auto* o=box(screen,22,y,436,74,0x1c2837,10);
      label(o,f[1],14,6,0xa8bdd1);
      auto* chart=lv_chart_create(o);lv_obj_set_pos(chart,14,24);lv_obj_set_size(chart,408,42);
      lv_obj_set_style_bg_opa(chart,LV_OPA_TRANSP,0);lv_obj_set_style_border_width(chart,0,0);
      lv_obj_set_style_pad_all(chart,0,0);lv_chart_set_div_line_count(chart,0,0);
      lv_chart_set_type(chart,LV_CHART_TYPE_BAR);lv_chart_set_point_count(chart,(uint32_t)f.size()-2);
      lv_chart_set_range(chart,LV_CHART_AXIS_PRIMARY_Y,0,100);
      auto* series=lv_chart_add_series(chart,color(0x7deac7),LV_CHART_AXIS_PRIMARY_Y);
      for(size_t j=2;j<f.size();j++)lv_chart_set_next_value(chart,series,std::atoi(f[j].c_str()));y+=82;
    }else if(f[0]=="APPLY"&&f.size()==2&&y+34<H){
      auto* o=lv_button_create(screen);lv_obj_set_pos(o,22,y);lv_obj_set_size(o,436,34);
      lv_obj_set_style_bg_color(o,color(ready?0x7deac7:0x2c3c4d),0);
      auto* txt=label(o,failed?"Apply locked":ready?f[1]:"Waiting for stream",0,0,ready?0x101723:0xa8bdd1);
      lv_obj_center(txt);if(!ready)lv_obj_add_state(o,LV_STATE_DISABLED);
      apply_control=o;lv_obj_add_event_cb(o,on_apply,LV_EVENT_CLICKED,nullptr);y+=41;
    }
  }
  lv_obj_update_layout(screen);
}
static void input(std::string line){
  std::stringstream ss(line); std::vector<std::string> f;
  for(std::string s;std::getline(ss,s,'|');)f.push_back(s);
  if(!line.empty()&&line.back()=='|')f.emplace_back(); // e.g. a unitless Readout
  if(f.empty())return;
  if(f[0]=="BEGIN"&&f.size()==2){banner=f[1];next.clear();}
  else if(f[0]=="END"&&f.size()==2){
    current=next;
    // Cleaning the screen during a drag destroys LVGL's pressed widget.
    // Queue just the newest frame; never let a held click commit new data.
    if(press){pending_ready=!failed&&f[1]=="1";pending_render=true;ready=false;}
    else{ready=!failed&&f[1]=="1";render();}
  }
  else if(f[0]=="POINTER"&&f.size()==4){
    mx=std::clamp(std::atoi(f[1].c_str()),0,W-1);my=std::clamp(std::atoi(f[2].c_str()),0,H-1);
    press=f[3]=="1";if(auto* dev=lv_indev_get_next(nullptr))lv_indev_read(dev);
    if(!press&&pending_render){pending_render=false;ready=pending_ready;render();}
  }else if(f[0]=="FAIL"){
    failed=true;ready=pending_ready=false;
    if(press)pending_render=true;else render();
  }else if(f[0]=="RESET"||f[0]=="RETRY"){
    if(f[0]=="RESET")levels.clear();
    applied=-1;commits=0;press=pending_render=ready=failed=false;
    banner="Waiting for OpenUI";next.clear();current.clear();render();
  }else if(f[0]=="STATE"){
    std::cout<<"STATE "<<(control?lv_slider_get_value(control):-1)<<" "<<ready<<" "<<applied<<" "<<commits<<"\n"<<std::flush;
  }else if(f[0]=="GEOMETRY"){
    std::cout<<"GEOMETRY";for(int k=0;k<5;k++)std::cout<<" "<<hitCoordinate(k);std::cout<<"\n"<<std::flush;
  }else if(f[0]=="QUIT")std::exit(0);
  else if(next.size()<80)next.push_back(f);
}
int main(int argc,char** argv){
  if(argc>1)output=argv[1];lv_init();
  auto* d=lv_display_create(W,H);lv_display_set_color_format(d,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(d,draw_buffer,nullptr,sizeof(draw_buffer),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(d,flush);
  auto* device=lv_indev_create();lv_indev_set_type(device,LV_INDEV_TYPE_POINTER);lv_indev_set_read_cb(device,mouse);
  fcntl(0,F_SETFL,fcntl(0,F_GETFL)|O_NONBLOCK);render();
  std::string pending;
  auto last=std::chrono::steady_clock::now();
  for(;;){
    char buf[4096];auto n=read(0,buf,sizeof buf);if(n==0)break;
    if(n>0){pending.append(buf,n);size_t pos;while((pos=pending.find('\n'))!=std::string::npos){input(pending.substr(0,pos));pending.erase(0,pos+1);}if(pending.size()>4096)pending.clear();}
    auto now=std::chrono::steady_clock::now();auto ms=std::chrono::duration_cast<std::chrono::milliseconds>(now-last).count();
    if(ms){lv_tick_inc((uint32_t)ms);last=now;}
    lv_timer_handler();if(repaint){repaint=false;snapshot();}
    std::this_thread::sleep_for(std::chrono::milliseconds(12));
  }
}
