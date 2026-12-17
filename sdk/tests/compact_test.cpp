#include <spectre/panel.hpp>
#include "lvgl.h"
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

#define CHECK(...) do { if(!(__VA_ARGS__)){std::fprintf(stderr,"At %d: %s\n",__LINE__,#__VA_ARGS__);std::abort();} }while(0)
using namespace spectre;
struct Host {
  int w,h,x=0,y=0;bool pressed=false;
  unsigned paints=0,applies=0;
  Panel panel;
  std::vector<uint16_t> slab,pixels;
  lv_display_t* screen=nullptr;
  lv_indev_t* pointer=nullptr;
  Host(int w,int h):w(w),h(h),slab(w*10),pixels(w*h){
    screen=lv_display_create(w,h);
    lv_display_set_user_data(screen,this);
    lv_display_set_color_format(screen,LV_COLOR_FORMAT_RGB565);
    lv_display_set_buffers(screen,slab.data(),nullptr,slab.size()*sizeof(uint16_t),LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(screen,[](lv_display_t* display,const lv_area_t* a,uint8_t* data){
      auto& h=*static_cast<Host*>(lv_display_get_user_data(display));
      CHECK(a->x1>=0&&a->y1>=0&&a->x2<h.w&&a->y2<h.h);
      auto* v=reinterpret_cast<uint16_t*>(data);
      for(int y=a->y1;y<=a->y2;y++)for(int x=a->x1;x<=a->x2;x++)h.pixels[y*h.w+x]=*v++;
      ++h.paints;lv_display_flush_ready(display);
    });
    pointer=lv_indev_create();lv_indev_set_display(pointer,screen);lv_indev_set_user_data(pointer,this);
    lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(pointer,[](lv_indev_t* i,lv_indev_data_t* d){
      auto& h=*static_cast<Host*>(lv_indev_get_user_data(i));
      d->point.x=h.x;d->point.y=h.y;d->state=h.pressed?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
    });
    auto* parent=lv_display_get_screen_active(screen);
    if(w!=width||h!=height)CHECK(panel.attach(parent).code==Error::InvalidViewport);
    CHECK(panel.attach(parent,{w,h}));
    panel.on_action([](void* ctx,const Action&){++static_cast<Host*>(ctx)->applies;},this);
  }
  ~Host(){lv_indev_delete(pointer);panel.detach();lv_display_delete(screen);}
  void paint(){lv_tick_inc(35);lv_refr_now(screen);}
  lv_obj_t* surface(){return lv_obj_get_child(lv_display_get_screen_active(screen),0);}
  void point(int px,int py,bool down){
    x=px;y=py;pressed=down;if(down)panel.pointer_active(true);
    lv_indev_read(pointer);if(!down)panel.pointer_active(false);
  }
  void click(int px,int py){point(px,py,true);point(px,py,false);}
  lv_obj_t* compact_scroll(){
    auto* vp=lv_obj_get_child(surface(),-1);
    CHECK(vp&&lv_obj_has_flag(vp,LV_OBJ_FLAG_SCROLLABLE));
    return vp;
  }
};

static std::string frame(int initial,bool final, bool composed){
  std::string s=composed?
    "BEGIN|COMPACT BENCH\nCOMPOSE\nGROUP|Stack|column|6|\nGROUP|Card|row|6|outline\nREADOUT|A|20| C\nREADOUT|B|40| C\nCLOSE\n":
    "BEGIN|COMPACT BENCH\nREADOUT|Temperatures|30| C\n";
  s+="LEVEL|flow|Flow target|"+std::to_string(initial)+
    "\nHISTORY|Recent|52|38|45|79|81|42\nAPPLY|Apply locally\n";
  if(composed)s+="CLOSE\n";
  s+=final?"END|1\n":"END|0\n";return s;
}
static void compact(int w,int h,bool composed){
  Host t(w,h);
  Generation token=0;
  CHECK(t.panel.begin("small",Start::Fresh,token));
  CHECK(t.panel.submit(token,{frame(42,false,composed)}));
  t.paint();
  const auto visual=t.pixels;
  auto s=t.panel.state();
  CHECK(t.paints>0&&s.level==42&&s.phase==Phase::Receiving);
  CHECK(s.geometry[0]>=0&&s.geometry[1]<w&&s.geometry[2]<h&&s.geometry[2]>=0);
  t.click(s.geometry[0]+(s.geometry[1]-s.geometry[0])*70/100,s.geometry[2]);
  const int value=t.panel.state().level;
  CHECK(value>=68&&value<=72&&t.applies==0);
  CHECK(t.panel.interrupt(token));CHECK(t.panel.begin("small",Start::Retry,token));
  CHECK(t.panel.submit(token,{frame(15,true,composed)}));
  t.paint();
  CHECK(t.panel.state().level==value&&t.panel.state().phase==Phase::Ready);
  CHECK(t.pixels!=visual);
  auto* vp=t.compact_scroll();
  CHECK(lv_obj_get_scroll_bottom(vp)>0);
  lv_obj_scroll_to_y(vp,1000,LV_ANIM_OFF);t.paint();
  s=t.panel.state();
  CHECK(s.geometry[3]>=0&&s.geometry[3]<w&&s.geometry[4]>=0&&s.geometry[4]<h);
  t.click(s.geometry[3],s.geometry[4]);
  CHECK(t.applies==1&&t.panel.state().applied==value);
  std::printf("PASS %dx%d LVGL %s: pixels, scroll, 70%% retry, and one real Apply\n",w,h,composed?"composed":"flat");
}
static lv_obj_t* find_chart(lv_obj_t* p){
  if(lv_obj_check_type(p,&lv_chart_class))return p;
  for(uint32_t i=0;i<lv_obj_get_child_count(p);i++){
    if(auto* chart=find_chart(lv_obj_get_child(p,i)))return chart;
  }
  return nullptr;
}

static void appearance(int w,int h,bool composed){
  Panel detached;
  CHECK(detached.set_theme({}).code==Error::NotAttached);
  Host t(w,h);
  Generation token=0;
  CHECK(t.panel.begin("styled",Start::Fresh,token));
  CHECK(t.panel.submit(token,{frame(42,false,composed)}));
  t.paint();
  const auto legacy=t.pixels;
  auto before=t.panel.state();
  CHECK(before.phase==Phase::Receiving&&before.level==42&&before.geometry[0]>0);
  auto* chart=find_chart(t.surface());
  CHECK(chart&&lv_chart_get_type(chart)==LV_CHART_TYPE_BAR);

  Theme theme;
  theme.surface=0xf3ede2;theme.card=0xfff9ef;theme.heading=0x2b2521;
  theme.text=0x332b25;theme.muted=0x624f44;theme.label=0x5b493a;
  theme.status=0x655548;theme.failure=0x912933;theme.accent=0x8a4b36;
  theme.on_accent=0xfff4e6;theme.inactive=0xe6d6c5;theme.history=0x9a5c42;
  theme.type=TypeScale::Editorial;theme.history_style=HistoryStyle::Line;theme.card_radius=5;
  auto invalid=theme;invalid.history=0xffffff01;
  CHECK(t.panel.set_theme(invalid).code==Error::InvalidTheme);
  t.paint();CHECK(t.pixels==legacy);

  const int x=before.geometry[0]+(before.geometry[1]-before.geometry[0])*70/100;
  const int y=before.geometry[2];
  t.click(x,y);
  const auto edited=t.panel.state().level;
  CHECK(edited>=68&&edited<=72&&t.panel.state().touched);
  t.point(x,y,true);
  CHECK(t.panel.set_theme(theme));t.paint();CHECK(t.pixels[0]==legacy[0]);
  CHECK(t.panel.state().phase==Phase::Receiving&&t.applies==0);
  CHECK(t.panel.interrupt(token));CHECK(t.panel.begin("styled",Start::Retry,token));
  CHECK(t.panel.submit(token,{frame(15,true,composed)}));
  CHECK(t.panel.state().phase==Phase::Receiving&&t.applies==0);
  t.point(x,y,false);t.paint();
  auto after=t.panel.state();
  CHECK(after.phase==Phase::Ready&&after.touched&&after.level==edited);
  CHECK(t.pixels[0]==lv_color_to_u16(lv_color_hex(theme.surface)));
  CHECK(t.pixels!=legacy);
  chart=find_chart(t.surface());
  CHECK(chart&&lv_chart_get_type(chart)==LV_CHART_TYPE_LINE);
  if(w!=width){lv_obj_scroll_to_y(t.compact_scroll(),1000,LV_ANIM_OFF);t.paint();}
  const auto ready=t.panel.state();
  CHECK(ready.geometry[3]>=0&&ready.geometry[4]>=0);
  t.click(ready.geometry[3],ready.geometry[4]);
  CHECK(t.applies==1&&t.panel.state().applied==after.level);
  CHECK(t.panel.set_theme({}));t.paint();
  CHECK(t.pixels[0]==legacy[0]&&t.panel.state().applied==after.level&&t.applies==1);

  // Single HISTORY samples avoid LVGL's line-renderer division by (point_count - 1).
  CHECK(t.panel.set_theme(theme));
  CHECK(t.panel.begin("single",Start::Fresh,token));
  CHECK(t.panel.submit(token,{"BEGIN|SINGLE SAMPLE\nHISTORY|Latest|61\nEND|1\n"}));
  t.paint();chart=find_chart(t.surface());
  CHECK(chart&&lv_chart_get_type(chart)==LV_CHART_TYPE_BAR);
  std::printf("PASS %dx%d LVGL theme tokens, native chart, deferred styling and one Apply\n",w,h);
}
int main(){
  lv_init();
  compact(320,240,false);
  compact(240,240,true);
  appearance(480,360,false);
  appearance(240,240,true);
}
