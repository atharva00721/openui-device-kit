// Desktop transport fixture: production firmware's SerialV1 parser and the
// real SDK/LVGL memory-backed display. No USB driver, hardware or ESP heap.
#include "framebuffer.hpp"
#include "serial_v1.hpp"
#include <cstdint>
#include <iostream>
#include <string>

namespace {
struct Bench {
  spectre::host::Framebuffer panel;
  std::uint32_t paints=0;
  static spectre::bench::Counters counters(void* ctx) {
    auto& self=*static_cast<Bench*>(ctx);
    return {self.paints,0,0};
  }
  static void touch(void* ctx,int x,int y,bool down) {
    auto& self=*static_cast<Bench*>(ctx);
    self.panel.point(x,y,down);
  }
  static void cancel(void* ctx) {
    auto& self=*static_cast<Bench*>(ctx);
    self.panel.point(self.panel.x,self.panel.y,false);
  }
};
Bench bench;
}

int main(int argc,char**) {
  lv_init();
  if(!bench.panel.boot())return 2;
  const bool enable_touch=argc>1;
  const spectre::bench::Host host{
    &bench,Bench::counters,enable_touch?Bench::touch:nullptr,enable_touch?Bench::cancel:nullptr
  };
  spectre::bench::SerialV1 target(bench.panel.panel,host,0xdad00);
  std::uint64_t now=0;
  for(std::string input;std::getline(std::cin,input);) {
    if(bench.panel.tick(17))++bench.paints;
    now+=17;
    const auto response=target.line(input,now);
    std::cout.write(response.text.data(),static_cast<std::streamsize>(response.size)).flush();
  }
  target.disconnected();
  bench.panel.close();
  return 0;
}
