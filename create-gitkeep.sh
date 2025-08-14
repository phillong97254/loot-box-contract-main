#!/bin/bash
# Lưu thành create-gitkeep.sh

# Tìm tất cả folder trống và tạo .gitkeep
find . -type d -empty -not -path "./.git/*" -exec touch {}/.gitkeep \;

echo "Created .gitkeep files in all empty directories"