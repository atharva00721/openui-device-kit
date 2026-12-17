#pragma once
#include <spectre/panel.hpp>
#include <array>
#include <cstdint>
#include <string_view>

namespace spectre::bench {
// No USB ISR, LVGL timer, or physical display code is owned here.
struct Counters { std::uint32_t paints=0,heap_free=0,heap_min=0; };
struct Metrics { std::uint32_t dma_free=0,dma_largest=0,main_stack_low=0; };
struct Host {
  void* context=nullptr;
  Counters (*counters)(void*)=nullptr;
  void (*touch)(void*,int,int,bool)=nullptr; // optional bench-only synthetic touch
  void (*cancel_touch)(void*)=nullptr;
  Metrics (*metrics)(void*)=nullptr;
};
struct Reply {
  std::array<char,224> text{};
  std::size_t size=0;
  std::string_view view() const { return {text.data(),size}; }
};

class SerialV1 {
public:
  static constexpr std::size_t max_line=384, max_chunk=128;
  static constexpr std::uint64_t timeout_ms=5000;
  explicit SerialV1(Panel& panel, Host host={},std::uint32_t boot_epoch=0) noexcept
    : panel_(panel),host_(host),epoch_(static_cast<std::uint64_t>(boot_epoch&0xfffffu)<<32) {}
  Reply line(std::string_view text,std::uint64_t now_ms);
  void tick(std::uint64_t now_ms);
  void disconnected();
  void overflow();
  std::uint64_t generation() const noexcept { return generation_; }
private:
  Panel& panel_;
  Host host_;
  std::array<char,max_frame_bytes> frame_{};
  std::uint64_t generation_=0, core_token_=0, progress_=0;
  const std::uint64_t epoch_;
  std::uint32_t sequence_=0;
  std::array<char,max_identity_bytes> hold_id_{};
  std::size_t hold_id_size_=0;
  std::size_t want_=0, have_=0;
  std::uint32_t crc_want_=0,crc_acc_=0xffffffff;
  bool receiving_=false,touch_down_=false;
  void cancel();
  void release_touch();
};
} // namespace spectre::bench
