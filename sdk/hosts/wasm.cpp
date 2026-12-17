#include "framebuffer.hpp"
#include <cstdint>
#include <string_view>

static spectre::host::Framebuffer host;
static char buffer[4096];

namespace {
constexpr spectre::Theme themes[]{
  {},
  {0x171a1e,0x22272d,0x4b545f,0xf1eee7,0xe0e4e8,0xaeb9c4,0xc3cbd2,
    0xb2bfca,0xffb3a1,0x9ac8de,0x14232b,0x759fa7,0x333d46,
    spectre::TypeScale::Editorial,spectre::HistoryStyle::Line,7},
  {0xf3ede2,0xfff9ef,0xaa9080,0x2b2521,0x332b25,0x624f44,0x5b493a,
    0x655548,0x912933,0x8a4b36,0xfff4e6,0x9a5c42,0xe6d6c5,
    spectre::TypeScale::Editorial,spectre::HistoryStyle::Line,5},
  {0x101820,0x192630,0x415362,0xf6f0dd,0xeae4d3,0xa8b8bc,0xc4d0cd,
    0xa4bdc8,0xffb3a1,0xa2c8e0,0x14242e,0x68869b,0x2f444e,
    spectre::TypeScale::Editorial,spectre::HistoryStyle::Bars,3},
};
}
extern "C" {
void boot(){lv_init();host.boot();}
int theme(unsigned id){
  if(id>=sizeof(themes)/sizeof(themes[0]))return static_cast<int>(spectre::Error::InvalidTheme);
  return static_cast<int>(host.panel.set_theme(themes[id]).code);
}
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
