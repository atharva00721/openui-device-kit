#include "usb_ingress.hpp"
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
std::uint64_t now_ms(){ return static_cast<std::uint64_t>(esp_timer_get_time()/1000); }
bool write_all(void*,std::string_view data){
  const auto end=now_ms()+30;
  while(!data.empty()){
    const auto now=now_ms();
    if(now>=end)return false;
    const int count=usb_serial_jtag_write_bytes(data.data(),data.size(),pdMS_TO_TICKS(end-now));
    if(count<=0||static_cast<std::size_t>(count)>data.size())return false;
    data.remove_prefix(static_cast<std::size_t>(count));
  }
  return true;
}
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
bench::Metrics metrics(void*){
  constexpr auto dma=MALLOC_CAP_INTERNAL|MALLOC_CAP_DMA;
  // IDF FreeRTOS reports these stack units in bytes, not words.
  return {static_cast<std::uint32_t>(heap_caps_get_free_size(dma)),
    static_cast<std::uint32_t>(heap_caps_get_largest_free_block(dma)),
    static_cast<std::uint32_t>(uxTaskGetStackHighWaterMark(nullptr))};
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
  pressed=false;lv_indev_reset(pointer,nullptr);lv_indev_read(pointer);panel.pointer_active(false);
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
#ifdef CONFIG_SPECTRE_BENCH_TOUCH
  pointer=lv_indev_create();
  if(!pointer)return;
  lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);lv_indev_set_display(pointer,display);
  lv_indev_set_read_cb(pointer,read_pointer);
  const bench::Host host{nullptr,counters,pointer_at,cancel_pointer,metrics};
#else
  const bench::Host host{nullptr,counters,nullptr,nullptr,metrics};
#endif
  static bench::SerialV1 proto(panel,host,esp_random());
  static bench::UsbIngress ingress(proto,write_all);
  // Local event only: this host does not write GPIOs or control equipment.
  panel.on_action([](void* ctx,const Action& a){
    char out[96];
    const auto n=std::snprintf(out,sizeof(out),"EVENT|apply_level|%d\n",a.value);
    if(n>0&&n<static_cast<int>(sizeof(out)))
      static_cast<bench::UsbIngress*>(ctx)->event({out,static_cast<std::size_t>(n)});
  },&ingress);
  std::array<char,256> chunk{};
  bool connected=false;
  auto last=now_ms();
  for(;;){
    const auto count=usb_serial_jtag_read_bytes(chunk.data(),chunk.size(),pdMS_TO_TICKS(9));
    const auto now=now_ms(), delta=now-last;last=now;
    if(delta)lv_tick_inc(static_cast<std::uint32_t>(delta));
    const bool link=usb_serial_jtag_is_connected();
    if(connected&&!link)ingress.disconnected();
    connected=link;
    // Bytes queued for the disconnected peer cannot start a new transfer.
    if(link&&count>0)ingress.feed({chunk.data(),static_cast<std::size_t>(count)},now);
    else ingress.tick(now);
    lv_timer_handler();
    if(count>0)vTaskDelay(1);
  }
}
