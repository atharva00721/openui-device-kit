# The upstream LVGL 9.4 install supplies lvgl.pc, not a CMake package.
# Preserve an application-provided lvgl::lvgl target if it is already configured.
if(NOT TARGET lvgl::lvgl)
  find_package(lvgl 9.4 CONFIG QUIET)
  if(NOT TARGET lvgl::lvgl)
    find_package(PkgConfig REQUIRED)
    pkg_check_modules(SPECTRE_LVGL REQUIRED IMPORTED_TARGET "lvgl>=9.4")
    add_library(lvgl::lvgl INTERFACE IMPORTED)
    target_link_libraries(lvgl::lvgl INTERFACE PkgConfig::SPECTRE_LVGL)
  endif()
endif()
