LVGL := .deps/lvgl
SDK_SRC := sdk/src/panel.cpp sdk/src/bridge.cpp
SDK_HDR := sdk/include/spectre/panel.hpp sdk/include/spectre/bridge.hpp sdk/hosts/framebuffer.hpp
CFLAGS := -O2 -DLV_CONF_INCLUDE_SIMPLE -I. -I$(LVGL)
SRC = $(shell if test -d $(LVGL)/src; then find $(LVGL)/src -name '*.c'; fi)
OBJ = $(patsubst $(LVGL)/src/%,.build/lvgl/%,$(SRC:.c=.o))
.PHONY: all deps clean mono mono-check
all: .build/panel
deps:
	@test -f $(LVGL)/lvgl.h || git clone --depth 1 --branch v9.4.0 https://github.com/lvgl/lvgl.git $(LVGL)
.build/lvgl/%.o: $(LVGL)/src/%.c lv_conf.h
	@mkdir -p $(@D)
	$(CC) $(CFLAGS) -c $< -o $@
.build/panel: panel.cpp $(SDK_SRC) $(SDK_HDR) lv_conf.h $(OBJ)
	@test -f $(LVGL)/lvgl.h || (echo 'Run make deps first'; exit 1)
	@mkdir -p $(@D)
	$(CXX) -std=c++17 $(CFLAGS) -Isdk/include panel.cpp $(SDK_SRC) $(OBJ) -lm -o $@
mono: .build/panel-mono
mono-check: mono
	node sdk/tests/mono-preview.mjs .build/panel-mono
.build/panel-mono: sdk/hosts/mono_preview.cpp sdk/src/panel.cpp sdk/include/spectre/panel.hpp lv_conf.h $(OBJ)
	@test -f $(LVGL)/lvgl.h || (echo 'Run make deps first'; exit 1)
	@mkdir -p $(@D)
	$(CXX) -std=c++17 $(CFLAGS) -Isdk/include sdk/hosts/mono_preview.cpp sdk/src/panel.cpp $(OBJ) -lm -o $@
clean:
	rm -rf .build
