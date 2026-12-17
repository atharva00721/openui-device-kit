#include <spectre/panel.hpp>
#include "lvgl.h"
#include <array>
#include <cstdint>
#include <iostream>

namespace {
constexpr int kWidth = spectre::width;
constexpr int kHeight = spectre::height;
alignas(64) std::array<std::uint16_t, kWidth * 20> draw_buffer{};
unsigned flush_count = 0;

void flush_cb(lv_display_t* display, const lv_area_t*, std::uint8_t*) {
  ++flush_count;
  lv_display_flush_ready(display);
}

constexpr std::string_view kShipItFrame =
    "BEGIN|OPENUI CARD\n"
    "COMPOSE\n"
    "GROUP|Stack|column|0|\n"
    "GROUP|Card|column|8|\n"
    "TEXT|All green|1\n"
    "READOUT|Tests|188|\n"
    "INERT|Ship it\n"
    "CLOSE\n"
    "CLOSE\n"
    "END|1\n";
}  // namespace

int main() {
  lv_init();
  lv_display_t* display = lv_display_create(kWidth, kHeight);
  if (!display) {
    std::cerr << "Failed to create LVGL display\n";
    return 1;
  }
  lv_display_set_color_format(display, LV_COLOR_FORMAT_RGB565);
  lv_display_set_buffers(display, draw_buffer.data(), nullptr,
                         draw_buffer.size() * sizeof(std::uint16_t),
                         LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display, flush_cb);

  spectre::Panel panel;
  if (auto r = panel.attach(lv_display_get_screen_active(display)); !r) {
    std::cerr << "attach failed: " << r.detail << "\n";
    lv_display_delete(display);
    return 1;
  }

  spectre::Generation token = 0;
  if (auto r = panel.replace_read_only("ship-it", {kShipItFrame}, token); !r) {
    std::cerr << "replace_read_only failed: " << r.detail
              << " (line " << r.line << ")\n";
    panel.detach();
    lv_display_delete(display);
    return 2;
  }

  lv_tick_inc(40);
  lv_timer_handler();
  lv_refr_now(display);

  const auto state = panel.state();
  panel.detach();
  lv_display_delete(display);

  if (flush_count == 0 || state.phase != spectre::Phase::Ready) {
    std::cerr << "Expected Ready state and at least one flush\n";
    return 3;
  }

  std::cout << "Rendered ship-it frame (generation " << token
            << ", flushes " << flush_count << ")\n";
  return 0;
}
