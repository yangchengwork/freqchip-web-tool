# AGENTS.md

This file provides guidance to Qoder (qoder.com) when working with code in this repository.

## 项目概述

这是一个用于FreqChip芯片的Web烧录工具项目。

## 部署架构

### 开发环境
- 本地开发环境: Windows 11
- 生产部署环境: Linux

### 访问路径
- ECS服务器首页: https://www.gumpyang.com.cn
- 烧录工具专用路径: https://www.gumpyang.com.cn/webserialburn
  - `/webserialburn/` 路径通过Nginx反向代理到本地电脑
  - 根路径 `/` 由ECS服务器本地处理

### SSL证书和反向代理
- 使用阿里云ECS服务器作为前端,通过Nginx反向代理
- ECS上配置Let's Encrypt SSL证书
- 通过内网穿透(推荐frp)将 `/webserialburn/` 路径的流量转发到本地开发机或生产Linux服务器

## 开发规范

### Git提交规范
- 使用中文进行git提交
- 遵循commitizen风格
- 不要提交生成的.o、.bin等二进制文件

### 代码规范
- C语言代码中,log和printf输出必须使用英文,不要使用中文
