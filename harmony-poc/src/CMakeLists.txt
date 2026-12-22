cmake_minimum_required(VERSION 3.4.1)
project(neighborprobe)

set(CMAKE_CXX_STANDARD 17)

add_library(neighborprobe SHARED neighbor_probe.cpp)

target_link_libraries(neighborprobe PUBLIC libace_napi.z.so)
