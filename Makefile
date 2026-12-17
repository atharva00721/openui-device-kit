LVGL := .deps/lvgl
CFLAGS := -O2 -DLV_CONF_INCLUDE_SIMPLE -I. -I$(LVGL)
SRC = $(shell find $(LVGL)/src -name '*.c')
OBJ = $(patsubst $(LVGL)/src/%,.build/lvgl/%,$(SRC:.c=.o))
.PHONY: all deps clean
all: .build/panel
deps:
	@test -f $(LVGL)/lvgl.h || git clone --depth 1 --branch v9.4.0 https://github.com/lvgl/lvgl.git $(LVGL)
.build/lvgl/%.o: $(LVGL)/src/%.c lv_conf.h
	@mkdir -p $(@D)
	$(CC) $(CFLAGS) -c $< -o $@
.build/panel: panel.cpp lv_conf.h $(OBJ)
	@test -f $(LVGL)/lvgl.h || (echo 'Run make deps first'; exit 1)
	@mkdir -p $(@D)
	$(CXX) -std=c++17 $(CFLAGS) panel.cpp $(OBJ) -lm -o $@
clean:
	rm -rf .build
