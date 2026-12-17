cmake_minimum_required(VERSION 3.18)
project(SpectreEmbedExample LANGUAGES C CXX)

get_filename_component(SPECTRE_REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../.." ABSOLUTE)

if(NOT TARGET lvgl::lvgl)
  set(SPECTRE_LVGL_DIR "${SPECTRE_REPO_ROOT}/.deps/lvgl" CACHE PATH "Path to LVGL 9.4 source tree")
  if(NOT EXISTS "${SPECTRE_LVGL_DIR}/lvgl.h")
    message(FATAL_ERROR
      "LVGL 9.4 not found at ${SPECTRE_LVGL_DIR}. Run 'make deps' in ${SPECTRE_REPO_ROOT} first.")
  endif()
  set(LV_BUILD_CONF_DIR "${SPECTRE_REPO_ROOT}" CACHE PATH "" FORCE)
  set(CONFIG_LV_BUILD_DEMOS OFF CACHE BOOL "" FORCE)
  set(CONFIG_LV_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
  set(CONFIG_LV_USE_THORVG_INTERNAL OFF CACHE BOOL "" FORCE)
  add_subdirectory("${SPECTRE_LVGL_DIR}" "${CMAKE_CURRENT_BINARY_DIR}/lvgl")
endif()

add_subdirectory("${SPECTRE_REPO_ROOT}" "${CMAKE_CURRENT_BINARY_DIR}/spectre-panel")

add_executable(embed-example main.cpp)
target_link_libraries(embed-example PRIVATE spectre_panel lvgl::lvgl)
