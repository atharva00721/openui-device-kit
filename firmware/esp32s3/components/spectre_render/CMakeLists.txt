# Same implementation and public API as desktop and WASM.
set(root "${CMAKE_CURRENT_LIST_DIR}/../../../..")
idf_component_register(SRCS "${root}/sdk/src/panel.cpp"
  INCLUDE_DIRS "${root}/sdk/include" REQUIRES lvgl)
target_compile_features(${COMPONENT_LIB} PUBLIC cxx_std_17)
