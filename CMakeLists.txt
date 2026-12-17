cmake_minimum_required(VERSION 3.18)
project(Spectre VERSION 0.1.0 LANGUAGES CXX)

include(GNUInstallDirs)
include(CMakePackageConfigHelpers)
include(cmake/FindSpectreLvgl.cmake)

add_library(spectre_panel STATIC sdk/src/panel.cpp sdk/src/bridge.cpp)
add_library(Spectre::Panel ALIAS spectre_panel)
set_target_properties(spectre_panel PROPERTIES EXPORT_NAME Panel)
target_compile_features(spectre_panel PUBLIC cxx_std_17)
target_include_directories(spectre_panel PUBLIC
  $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/sdk/include>
  $<INSTALL_INTERFACE:${CMAKE_INSTALL_INCLUDEDIR}>)
target_link_libraries(spectre_panel PRIVATE $<BUILD_INTERFACE:lvgl::lvgl> $<INSTALL_INTERFACE:lvgl::lvgl>)

option(SPECTRE_BUILD_TESTS "Build native SDK lifecycle and semantic tests" OFF)
if(SPECTRE_BUILD_TESTS)
  enable_testing()
  add_executable(spectre_sdk_test sdk/tests/panel_test.cpp)
  target_link_libraries(spectre_sdk_test PRIVATE Spectre::Panel lvgl::lvgl)
  add_test(NAME sdk_lifecycle COMMAND spectre_sdk_test)
  add_executable(spectre_compact_test sdk/tests/compact_test.cpp)
  target_link_libraries(spectre_compact_test PRIVATE Spectre::Panel lvgl::lvgl)
  add_test(NAME sdk_compact_viewports COMMAND spectre_compact_test)
  add_executable(spectre_robustness_test sdk/tests/robustness_test.cpp)
  target_link_libraries(spectre_robustness_test PRIVATE Spectre::Panel lvgl::lvgl)
  add_test(NAME sdk_transactional_robustness COMMAND spectre_robustness_test)
endif()

set(SPECTRE_INSTALL_DEFAULT OFF)
if(CMAKE_SOURCE_DIR STREQUAL CMAKE_CURRENT_SOURCE_DIR)
  set(SPECTRE_INSTALL_DEFAULT ON)
endif()
option(SPECTRE_INSTALL "Install Spectre CMake package" ${SPECTRE_INSTALL_DEFAULT})
if(SPECTRE_INSTALL)
  set(package_dir "${CMAKE_INSTALL_LIBDIR}/cmake/Spectre")
  install(TARGETS spectre_panel EXPORT SpectreTargets ARCHIVE DESTINATION "${CMAKE_INSTALL_LIBDIR}")
  install(DIRECTORY sdk/include/ DESTINATION "${CMAKE_INSTALL_INCLUDEDIR}")
  install(FILES sdk/CONTRACT.md LICENSE DESTINATION "${CMAKE_INSTALL_DATADIR}/Spectre")
  install(EXPORT SpectreTargets NAMESPACE Spectre:: DESTINATION "${package_dir}")
  configure_package_config_file(cmake/SpectreConfig.cmake.in "${CMAKE_CURRENT_BINARY_DIR}/SpectreConfig.cmake"
    INSTALL_DESTINATION "${package_dir}")
  write_basic_package_version_file("${CMAKE_CURRENT_BINARY_DIR}/SpectreConfigVersion.cmake"
    COMPATIBILITY SameMinorVersion)
  install(FILES "${CMAKE_CURRENT_BINARY_DIR}/SpectreConfig.cmake"
    "${CMAKE_CURRENT_BINARY_DIR}/SpectreConfigVersion.cmake" cmake/FindSpectreLvgl.cmake
    DESTINATION "${package_dir}")
endif()
