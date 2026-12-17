LVGL := ../.deps/lvgl
SDK := ../sdk
ZIG ?= .toolchain/ziglang/zig
CFLAGS := -target wasm32-wasi -Oz -DLV_CONF_INCLUDE_SIMPLE -I. -I$(LVGL) -fno-stack-protector
SRC = $(shell find $(LVGL)/src -name '*.c')
OBJ = $(patsubst $(LVGL)/src/%,.build/lvgl/%,$(SRC:.c=.o))
HOST = $(SDK)/hosts/wasm.cpp
PANEL = $(SDK)/src/panel.cpp $(SDK)/src/bridge.cpp
HEADERS = $(wildcard $(SDK)/include/spectre/*.hpp $(SDK)/hosts/*.hpp)
.PHONY: all objects
all: site/panel.wasm
objects: $(OBJ)
.build/lvgl/%.o: $(LVGL)/src/%.c lv_conf.h
	@mkdir -p $(@D)
	$(ZIG) cc $(CFLAGS) -c $< -o $@
site/panel.wasm: $(HOST) $(PANEL) $(HEADERS) lv_conf.h $(OBJ)
	$(ZIG) c++ -std=c++17 $(CFLAGS) -I$(SDK)/include -fno-exceptions -mexec-model=reactor -Wl,--export=boot -Wl,--export=tick -Wl,--export=command -Wl,--export=readState -Wl,--export=theme -Wl,--export=fb -Wl,--export=buf -Wl,--strip-all $(HOST) $(PANEL) $(OBJ) -lm -o $@
