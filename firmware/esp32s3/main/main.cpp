#include "serial_v1.hpp"
#include "driver/usb_serial_jtag.h"
#include "esp_heap_caps.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "lvgl.h"
#include "sdkconfig.h"
#include <array>
#include <cstdint>
#include <cstdio>
#include <string_view>

namespace {
using namespace spectre;
constexpr int rows=10;
alignas(64) std::array<uint16_t,width*rows> slab{};
std::uint32_t paints=0;
Panel panel;
#ifdef CONFIG_SPECTRE_BENCH_TOUCH
lv_indev_t* pointer=nullptr;
int x=0,y=0; bool pressed=false;
#endif
void write(std::string_view data){
  if(!data.empty())usb_serial_jtag_write_bytes(data.data(),data.size(),pdMS_TO_TICKS(30));
}
std::uint64_t now_ms(){ return static_cast<std::uint64_t>(esp_timer_get_time()/1000); }
// Headless bench sink. A future display profile must call flush-ready only
// after panel transfer completes. This build never configures display GPIOs.
void flush(lv_display_t* display,const lv_area_t*,std::uint8_t*){
  ++paints;lv_display_flush_ready(display);
}
bench::Counters counters(void*){
  constexpr auto caps=MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT;
  return {paints,static_cast<std::uint32_t>(heap_caps_get_free_size(caps)),
    static_cast<std::uint32_t>(heap_caps_get_minimum_free_size(caps))};
}
#ifdef CONFIG_SPECTRE_BENCH_TOUCH
void read_pointer(lv_indev_t*,lv_indev_data_t* d){
  d->point.x=x;d->point.y=y;d->state=pressed?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
}
void pointer_at(void*,int px,int py,bool down){
  x=px;y=py;pressed=down;
  if(down)panel.pointer_active(true);
  lv_indev_read(pointer);
  if(!down)panel.pointer_active(false);
}
void cancel_pointer(void*){
  pressed=false;lv_indev_reset(pointer,nullptr);panel.pointer_active(false);
}
#endif
}

extern "C" void app_main(){
  usb_serial_jtag_driver_config_t usb=USB_SERIAL_JTAG_DRIVER_CONFIG_DEFAULT();
  usb.rx_buffer_size=1024;usb.tx_buffer_size=512;
  if(usb_serial_jtag_driver_install(&usb)!=ESP_OK)return;
  lv_init();
  auto* display=lv_display_create(width,height);
  if(!display)return;
  lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display,slab.data(),nullptr,slab.size()*sizeof(std::uint16_t),LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display,flush);
  if(!panel.attach(lv_display_get_screen_active(display)))return;
  // Local event only: this host does not write GPIOs or control equipment.
  panel.on_action([](void*,const Action& a){
    char out[96];
    const auto n=std::snprintf(out,sizeof(out),"EVENT|apply_level|%d\n",a.value);
    if(n>0&&n<static_cast<int>(sizeof(out)))write({out,static_cast<std::size_t>(n)});
  });
#ifdef CONFIG_SPECTRE_BENCH_TOUCH
  pointer=lv_indev_create();
  if(!pointer)return;
  lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);lv_indev_set_display(pointer,display);
  lv_indev_set_read_cb(pointer,read_pointer);
  const bench::Host host{nullptr,counters,pointer_at,cancel_pointer};
#else
  const bench::Host host{nullptr,counters,nullptr,nullptr};
#endif
  static bench::SerialV1 proto(panel,host,esp_random());
  std::array<char,bench::SerialV1::max_line> line{};
  std::array<char,256> chunk{};
  std::size_t used=0;
  bool discard=false,connected=false;
  auto last=now_ms();
  for(;;){
    const auto m=usb_serial_jtag_read_bytes(chunk.data(),chunk.size(),pdMS_TO_TICKS(9));
    const auto now=now_ms(), delta=now-last;last=now;
    if(delta)lv_tick_inc(static_cast<std::uint32_t>(delta));
    const bool link=usb_serial_jtag_is_connected();
    if(connected&&!link){
      proto.disconnected();used=0;discard=false;
    }
    connected=link;
    proto.tick(now);
    for(int i=0;i<m;i++){
      if(chunk[i]=='\n'){
        if(discard)write("ERR|?|line-limit\n");
        else if(used)write(proto.line({line.data(),used},now_ms()).view());
        used=0;discard=false;
      }else if(!discard){
        if(used>=line.size()){proto.overflow();used=0;discard=true;}
        else line[used++]=chunk[i];
      }
    }
    lv_timer_handler();
    if(m>0)vTaskDelay(1);
  }
}
