#pragma once
#include "serial_v1.hpp"
#include <array>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace spectre::bench {

// Delimits USB byte chunks independently of Frame V1. On a partial-line
// timeout or overflow, quarantine the entire line through the next LF; never
// dispatch a suffix as a command. Completion events can emit in the control
// callback, but protocol cancellation is deferred until back in the owner loop.
class UsbIngress {
public:
  using Sink=bool(*)(void*,std::string_view);
  static constexpr std::uint64_t line_timeout_ms=1500;
  UsbIngress(SerialV1& device,Sink sink,void* context=nullptr) noexcept
    : device_(device),sink_(sink),context_(context) {}
  void feed(std::string_view bytes,std::uint64_t now_ms);
  void tick(std::uint64_t now_ms);
  void disconnected();
  void event(std::string_view text);
private:
  enum class Drop : std::uint8_t { None, TooLong, TimedOut, Transport };
  SerialV1& device_;
  Sink sink_;
  void* context_;
  std::array<char,SerialV1::max_line> line_{};
  std::size_t used_=0;
  std::uint64_t last_byte_=0;
  Drop drop_=Drop::None;
  bool tx_split_=false, tx_fault_=false;
  bool send(std::string_view text);
  bool settle_tx_fault();
  void quarantine(Drop reason);
};
} // namespace spectre::bench
