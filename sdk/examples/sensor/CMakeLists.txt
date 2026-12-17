cmake_minimum_required(VERSION 3.18)
project(SpectreSensor LANGUAGES CXX)

find_package(Spectre 0.1.0 EXACT CONFIG REQUIRED)
add_executable(sensor-example main.cpp)
# This executable owns the display, so it also links LVGL, independently of
# Spectre's own implementation dependency.
target_link_libraries(sensor-example PRIVATE Spectre::Panel lvgl::lvgl)
