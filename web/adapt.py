from pathlib import Path
src=Path("panel.cpp").read_text()
def omit(s,a,b):
    lo=s.index(a);hi=s.index(b,lo)
    return s[:lo]+s[hi:]
src=omit(src,"static void snapshot(){","static lv_obj_t* label")
src=src.replace("#include <thread>", "").replace("#include <iostream>","")
src=omit(src,'  std::cout<<"APPLIED ','\n}')
src=omit(src,'  }else if(f[0]=="STATE")','  else if(next.size()')
src=src.replace('  else if(next.size()', '  }else if(next.size()')
src=src[:src.index('int main(')]+'extern "C" void boot(){\n  lv_init();\n'+src[src.index("  auto* d=lv_display_create"):src.index("  fcntl(0,")]+"""
  render();
}
static char linebuf[4096];
extern "C" {
  char* buf(){return linebuf;}
  void command(unsigned n){if(n<sizeof(linebuf))input(std::string(linebuf,n));}
  int readState(int k){
    switch(k){case 0:return control?lv_slider_get_value(control):-1;case 1:return ready;
              case 2:return applied;case 3:return commits;case 4:return failed;
              case 5:return !current_level.empty() && levels.count(current_level) && levels.at(current_level).touched;
              case 6:case 7:case 8:case 9:case 10:return hitCoordinate(k-6);}
    return -1;
  }
  uint16_t* fb(){return frame;}
  int tick(uint32_t ms){lv_tick_inc(ms);lv_timer_handler();bool redraw=repaint;repaint=false;return redraw;}
}
"""
Path('panel-web.cpp').write_text(src)
Path('live-web.mjs').write_text(Path('live.mjs').read_text().replace('Buffer.byteLength(chunk)','new TextEncoder().encode(chunk).byteLength'))
