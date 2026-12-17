#include <spectre/panel.hpp>
#include "lvgl.h"
#include <array>
#include <cstdio>
#include <cstdlib>
#include <string>
using namespace spectre;

#define REQUIRE(...) do { if(!(__VA_ARGS__)){std::fprintf(stderr,"Test line %d: %s\n",__LINE__,#__VA_ARGS__);std::abort();} }while(0)
static std::array<std::uint16_t,width*12> draw;
static Panel panel;
static bool down=false;
static int x=0,y=0;
static lv_indev_t* input=nullptr;

static void point(int px,int py,bool pressed){
  x=px;y=py;down=pressed;
  if(down)panel.pointer_active(true);
  lv_indev_read(input);
  if(!down)panel.pointer_active(false);
}
static void click(int x0,int y0){point(x0,y0,true);point(x0,y0,false);}
static std::string frame(int value,bool final,std::string_view id="pressure"){
  return "BEGIN|Bench calibration\nREADOUT|Pressure|101.5| kPa\nLEVEL|"+std::string(id)+"|Calibrate|"+
    std::to_string(value)+"\nAPPLY|Save local calibration\nEND|"+(final?"1\n":"0\n");
}
struct Watch { int count=0,value=-1; Generation token=0; std::string id,doc,action; };

int main(){
  REQUIRE(version_major==0&&version_minor==1&&wire_version==1);
  lv_init();
  auto* display=lv_display_create(width,height);
  lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display,draw.data(),nullptr,draw.size()*sizeof(std::uint16_t),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display,[](lv_display_t* d,const lv_area_t*,uint8_t*){lv_display_flush_ready(d);});
  input=lv_indev_create();
  lv_indev_set_display(input,display);
  lv_indev_set_type(input,LV_INDEV_TYPE_POINTER);
  lv_indev_set_read_cb(input,[](lv_indev_t*,lv_indev_data_t* d){
    d->point.x=x;d->point.y=y;d->state=down?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
  });

  auto* parent=lv_display_get_screen_active(display);
  const auto initial_children=lv_obj_get_child_count(parent);
  Generation a=0,b=0,c=0;
  REQUIRE(panel.begin("flow",Start::Fresh,a).code==Error::NotAttached);
  REQUIRE(panel.attach(parent));
  REQUIRE(lv_obj_get_child_count(parent)==initial_children+1);
  REQUIRE(panel.attach(parent).code==Error::AlreadyAttached);
  REQUIRE(panel.begin("wrong id",Start::Fresh,a).code==Error::InvalidIdentity);
  REQUIRE(panel.begin("flow",Start::Fresh,a));

  Watch w;
  panel.on_action([](void* self,const Action& action){
    auto& w=*static_cast<Watch*>(self);
    ++w.count;w.value=action.value;w.token=action.generation;w.doc=action.document_id;
    w.id=action.control_id;w.action=action.action_id;
  },&w);
  REQUIRE(panel.submit(a,{frame(42,false)}));
  auto s=panel.state();
  REQUIRE(s.phase==Phase::Receiving && s.level==42 && s.commits==0);
  REQUIRE(s.geometry[0]>=0 && s.geometry[1]>s.geometry[0] && s.geometry[4]>=0);
  const int pos=s.geometry[0]+(s.geometry[1]-s.geometry[0])*70/100;
  click(pos,s.geometry[2]);
  auto edited=panel.state().level;
  REQUIRE(edited>=68&&edited<=72&&panel.state().touched);
  point(s.geometry[3],s.geometry[4],true);
  REQUIRE(panel.interrupt(a));
  point(s.geometry[3],s.geometry[4],false);
  click(s.geometry[3],s.geometry[4]);
  REQUIRE(panel.state().phase==Phase::Interrupted && w.count==0);
  REQUIRE(panel.submit(a,{frame(15,true)}).code==Error::StreamClosed);
  REQUIRE(panel.begin("new-doc",Start::Retry,b).code==Error::WrongRetry);
  REQUIRE(panel.begin("flow",Start::Retry,b)&&b!=a);
  REQUIRE(panel.interrupt(a).code==Error::StaleGeneration);
  REQUIRE(panel.submit(a,{frame(15,true)}).code==Error::StaleGeneration);
  REQUIRE(panel.submit(b,{frame(15,true)}));
  s=panel.state();REQUIRE(s.phase==Phase::Ready&&s.level==edited);
  click(s.geometry[3],s.geometry[4]);
  REQUIRE(w.count==1&&w.value==edited&&w.token==b&&w.doc=="flow"&&w.id=="pressure"&&w.action=="apply_level");
  REQUIRE(panel.submit(b,{frame(23,true)}).code==Error::StreamClosed);

  REQUIRE(panel.begin("flow",Start::Fresh,c));
  REQUIRE(panel.submit(c,{frame(24,false,"other")}));
  REQUIRE(panel.state().level==24&&!panel.state().touched);
  auto err=panel.submit(c,{"BEGIN|Bench\nLEVEL|other|Calibrate|nan\nEND|1\n"});
  REQUIRE(err.code==Error::InvalidFrame&&err.line==2&&panel.state().level==24&&panel.state().phase==Phase::Interrupted);
  REQUIRE(panel.begin("flow",Start::Retry,c));
  REQUIRE(panel.submit(c,{frame(36,true,"third")}));
  REQUIRE(panel.state().level==36&&!panel.state().touched);
  REQUIRE(w.count==1);

  const struct { const char* name; FrameV1 frame; Error code; } bad[]={
    {"truncated",{"BEGIN|test\nLEVEL|x|Level|10"},Error::InvalidFrame},
    {"extra",{"BEGIN|a\nREADOUT|X|10|\nEND|1\nTEXT|x|0"},Error::InvalidFrame},
    {"apply without level",{"BEGIN|a\nAPPLY|Save\nEND|1"},Error::InvalidFrame},
    {"invalid layout",{"BEGIN|a\nCOMPOSE\nGROUP|Stack|row|8|\nTEXT|hello|0\nEND|1"},Error::InvalidFrame},
    {"bad history",{"BEGIN|a\nHISTORY|Range|101\nEND|1"},Error::InvalidFrame},
    {"unknown",{"BEGIN|a\nWHATEVER|External\nEND|1"},Error::InvalidFrame},
    {"oversized field",{"BEGIN|0123456789012345678901234567890123456789012345678901234567890123456\nREADOUT|X|1|\nEND|1"},Error::Limit},
    {"unknown version",{"BEGIN|Title\nREADOUT|X|1|\nEND|1",2},Error::UnsupportedVersion},
    {"divider extra field",{"BEGIN|a\nDIVIDER|extra\nEND|1"},Error::InvalidFrame},
    {"badge invalid tone",{"BEGIN|a\nBADGE|Ready|blue\nEND|1"},Error::InvalidFrame},
    {"badge label over 32 bytes",{"BEGIN|a\nBADGE|012345678901234567890123456789012|neutral\nEND|1"},Error::InvalidFrame},
    {"progress negative max",{"BEGIN|a\nPROGRESS|Build|50|-10\nEND|1"},Error::InvalidFrame},
    {"progress value over max",{"BEGIN|a\nPROGRESS|Build|101|100\nEND|1"},Error::InvalidFrame},
    {"progress nan value",{"BEGIN|a\nPROGRESS|Build|nan|100\nEND|1"},Error::InvalidFrame},
  };
  for(const auto& case_:bad){
    REQUIRE(panel.begin("invalid",Start::Fresh,c));
    auto bad_result=panel.submit(c,case_.frame);
    if(bad_result.code!=case_.code)std::fprintf(stderr,"%s: %s\n",case_.name,bad_result.detail);
    REQUIRE(bad_result.code==case_.code);
    REQUIRE(panel.state().phase==Phase::Interrupted&&w.count==1);
  }
  // Valid Divider, Badge, and Progress in composed and flat frames, plus malformed preservation check.
  const std::string components_composed=
    "BEGIN|Components\nCOMPOSE\nGROUP|Stack|column|8|\nGROUP|Card|column|8|outline\n"
    "TEXT|Build status|1\nDIVIDER\nBADGE|Neutral|neutral\nBADGE|Ready|success\n"
    "BADGE|Slow|warning\nBADGE|Error|danger\nPROGRESS|Tests|75|100\nCLOSE\nCLOSE\nEND|1\n";
  REQUIRE(panel.begin("components-composed",Start::Fresh,c));
  REQUIRE(panel.submit(c,{"BEGIN|Components\nCOMPOSE\nGROUP|Stack|column|8|\nDIVIDER\nBADGE|Pending|neutral\nPROGRESS|Tests|25|100\nCLOSE\nEND|0\n"}));
  REQUIRE(panel.state().phase==Phase::Receiving);
  REQUIRE(panel.submit(c,{components_composed}));
  REQUIRE(panel.state().phase==Phase::Ready);

  const std::string components_flat=
    "BEGIN|Flat components\nDIVIDER\nBADGE|Online|success\nPROGRESS|Upload|3|5\nEND|1\n";
  REQUIRE(panel.replace_read_only("components-flat",{components_flat},c));
  REQUIRE(panel.state().phase==Phase::Ready);
  // Malformed replace_read_only leaves previous Ready state untouched.
  Generation prev_gen=c;
  REQUIRE(panel.replace_read_only("components-bad",{"BEGIN|Bad\nPROGRESS|X|10|0\nEND|1\n"},c).code==Error::InvalidFrame);
  REQUIRE(c==prev_gen && panel.state().phase==Phase::Ready);
  REQUIRE(panel.begin("oversized",Start::Fresh,c));
  REQUIRE(panel.submit(c,{std::string(max_frame_bytes+1,'a')}).code==Error::Limit);
  REQUIRE(panel.begin("bounded",Start::Fresh,c));
  for(int i=0;i<32;i++)REQUIRE(panel.submit(c,{frame(12,false,"id-"+std::to_string(i))}));
  REQUIRE(panel.submit(c,{frame(18,false,"id-32")}).code==Error::Limit);
  panel.detach();REQUIRE(lv_obj_get_child_count(parent)==initial_children);
  REQUIRE(panel.attach(parent));
  REQUIRE(panel.submit(c,{frame(25,true)}).code==Error::StreamClosed);
  REQUIRE(panel.begin("reloaded",Start::Fresh,c)&&panel.state().level==-1&&panel.state().commits==0);
  REQUIRE(panel.submit(c,{frame(25,true)}));
  REQUIRE(panel.state().level==25&&!panel.state().touched);
  panel.detach();
  lv_indev_delete(input);lv_display_delete(display);
  std::puts("PASS SDK lifecycle, stable generations and IDs, action callback, invalid wire and input bounds");
}
