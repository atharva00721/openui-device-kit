#include "framebuffer.hpp"
#include <cstdint>
#include <string_view>

static spectre::host::Framebuffer host;
static char buffer[4096];

extern "C" {
void boot(){lv_init();host.boot();}
char* buf(){return buffer;}
void command(unsigned n){if(n<sizeof(buffer))host.line(std::string_view(buffer,n));}
int readState(int k){
  const auto s=host.panel.state();
  switch(k){
    case 0:return s.level;
    case 1:return s.phase==spectre::Phase::Ready;
    case 2:return s.applied;
    case 3:return static_cast<int>(s.commits);
    case 4:return s.phase==spectre::Phase::Interrupted;
    case 5:return s.touched;
  }
  return k>=6&&k<=10?s.geometry[k-6]:-1;
}
std::uint16_t* fb(){return host.pixels.data();}
int tick(std::uint32_t ms){return host.tick(ms);}
}
