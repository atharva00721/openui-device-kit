idf_component_register(SRCS "main.cpp" "serial_v1.cpp" "usb_ingress.cpp" INCLUDE_DIRS "."
  REQUIRES spectre_render esp_driver_usb_serial_jtag esp_timer esp_hw_support heap)
target_compile_features(${COMPONENT_LIB} PRIVATE cxx_std_17)
