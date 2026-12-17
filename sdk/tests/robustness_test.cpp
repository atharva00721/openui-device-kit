#include <spectre/panel.hpp>
#include "lvgl.h"
#include <array>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

namespace {
using namespace spectre;
std::array<std::uint16_t,width*12> draw;
unsigned trial;
#define CHECK(...) do { if(!(__VA_ARGS__)){std::fprintf(stderr,"Wire seed 0x2b63cc51 trial %u, line %d: %s\n",trial,__LINE__,#__VA_ARGS__);std::abort();} }while(0)

lv_obj_t* find_label(lv_obj_t* node,const char* text){
  if(lv_obj_check_type(node,&lv_label_class)&&std::strcmp(lv_label_get_text(node),text)==0)
    return node;
  for(std::uint32_t child=0;child<lv_obj_get_child_count(node);++child)
    if(auto* found=find_label(lv_obj_get_child(node,child),text))return found;
  return nullptr;
}

std::size_t sample(std::uint32_t& seed,std::size_t max){
  seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;
  return seed%max;
}
}

int main(){
  lv_init();
  auto* display=lv_display_create(width,height);
  lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display,draw.data(),nullptr,draw.size()*sizeof(draw[0]),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display,[](lv_display_t* d,const lv_area_t*,uint8_t*){lv_display_flush_ready(d);});
  auto* parent=lv_display_get_screen_active(display);
  Panel panel;
  CHECK(panel.attach(parent));
  Generation generation=0;
  const std::string baseline=
    "BEGIN|Baseline monitor\nCOMPOSE\nGROUP|Stack|column|6|\nTEXT|Baseline proof|1\nCLOSE\nEND|1\n";
  CHECK(panel.replace_read_only("baseline",{baseline},generation));
  const auto before=panel.state();
  auto* previous=find_label(parent,"Baseline proof");
  CHECK(previous && before.phase==Phase::Ready);
  const auto children=lv_obj_get_child_count(parent);

  const std::array<std::string,2> candidates={
    "BEGIN|Candidate monitor\nREADOUT|Candidate label|25|kPa\nEND|1\n",
    "BEGIN|Candidate monitor\nCOMPOSE\nGROUP|Stack|column|6|\nTEXT|Candidate label|1\nCLOSE\nEND|1\n"
  };
  auto seed=std::uint32_t{0x2b63cc51};
  for(trial=0;trial<1000;++trial){
    auto frame=candidates[sample(seed,candidates.size())];
    const auto label=frame.find("Candidate label");
    CHECK(label!=std::string::npos);
    const auto offset=label+sample(seed,std::strlen("Candidate label")+1);
    switch(trial%4){
      case 0: frame.resize(offset);break; // Truncated before END.
      case 1: frame.insert(offset,1,'|');break; // Accidental separator in a label.
      case 2: frame.insert(offset,65+sample(seed,96),'Z');break; // Oversized label.
      case 3: frame.insert(offset,1,static_cast<char>(1+sample(seed,8)));break; // Bad input byte.
    }
    auto unaffected=generation;
    const auto result=panel.replace_read_only("candidate",{frame},unaffected);
    CHECK(result.code==Error::InvalidFrame||result.code==Error::Limit);
    CHECK(result.line>0);
    CHECK(unaffected==generation);
    const auto after=panel.state();
    CHECK(after.phase==before.phase&&after.level==before.level&&after.commits==before.commits);
    CHECK(lv_obj_get_child_count(parent)==children);
    CHECK(find_label(parent,"Baseline proof")==previous);
    CHECK(!find_label(parent,"Candidate label"));
  }
  // The rejection path must not make the next valid replacement unusable.
  CHECK(panel.replace_read_only("candidate",{candidates[1]},generation));
  CHECK(find_label(parent,"Candidate label")&&!find_label(parent,"Baseline proof"));
  panel.detach();
  lv_display_delete(display);
  std::puts("PASS 1000 deterministic wire mutations preserved the previous native tree");
}
