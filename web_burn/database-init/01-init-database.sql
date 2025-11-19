-- FreqChip Web烧录工具 - 数据库初始化脚本
-- 此文件在容器首次启动时自动执行

-- 设置字符集
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 创建烧录记录表
CREATE TABLE IF NOT EXISTS `burn_records` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `device_id` varchar(100) NOT NULL COMMENT '设备ID',
  `chip_model` varchar(50) NOT NULL COMMENT '芯片型号',
  `firmware_file` varchar(255) NOT NULL COMMENT '固件文件名',
  `firmware_size` int(11) NOT NULL DEFAULT '0' COMMENT '固件文件大小(bytes)',
  `burn_status` enum('pending','burning','success','failed') NOT NULL DEFAULT 'pending' COMMENT '烧录状态',
  `start_time` datetime DEFAULT NULL COMMENT '开始时间',
  `end_time` datetime DEFAULT NULL COMMENT '结束时间',
  `duration_ms` int(11) DEFAULT NULL COMMENT '烧录耗时(毫秒)',
  `error_message` text COMMENT '错误信息',
  `user_agent` varchar(255) DEFAULT NULL COMMENT '用户代理',
  `ip_address` varchar(45) DEFAULT NULL COMMENT '客户端IP地址',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_device_id` (`device_id`),
  KEY `idx_chip_model` (`chip_model`),
  KEY `idx_burn_status` (`burn_status`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='烧录记录表';

-- 创建固件文件管理表
CREATE TABLE IF NOT EXISTS `firmware_files` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `file_name` varchar(255) NOT NULL COMMENT '文件名',
  `original_name` varchar(255) NOT NULL COMMENT '原始文件名',
  `file_path` varchar(500) NOT NULL COMMENT '文件路径',
  `file_size` int(11) NOT NULL DEFAULT '0' COMMENT '文件大小(bytes)',
  `file_hash` varchar(64) DEFAULT NULL COMMENT '文件SHA256哈希',
  `chip_model` varchar(50) NOT NULL COMMENT '适用芯片型号',
  `firmware_version` varchar(50) DEFAULT NULL COMMENT '固件版本',
  `description` text COMMENT '文件描述',
  `upload_status` enum('uploading','completed','failed') NOT NULL DEFAULT 'uploading' COMMENT '上传状态',
  `is_active` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否启用',
  `download_count` int(11) NOT NULL DEFAULT '0' COMMENT '下载次数',
  `uploaded_by` varchar(100) DEFAULT NULL COMMENT '上传者',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_file_hash` (`file_hash`),
  KEY `idx_chip_model` (`chip_model`),
  KEY `idx_firmware_version` (`firmware_version`),
  KEY `idx_is_active` (`is_active`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='固件文件管理表';

-- 创建芯片配置表
CREATE TABLE IF NOT EXISTS `chip_configs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `chip_model` varchar(50) NOT NULL COMMENT '芯片型号',
  `config_name` varchar(100) NOT NULL COMMENT '配置名称',
  `baud_rate` int(11) NOT NULL DEFAULT '115200' COMMENT '波特率',
  `protocol` varchar(20) NOT NULL DEFAULT 'uart' COMMENT '通信协议',
  `flash_size` int(11) DEFAULT NULL COMMENT 'Flash大小(bytes)',
  `page_size` int(11) DEFAULT NULL COMMENT '页面大小(bytes)',
  `sector_size` int(11) DEFAULT NULL COMMENT '扇区大小(bytes)',
  `config_json` json DEFAULT NULL COMMENT '配置参数JSON',
  `is_default` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否默认配置',
  `is_active` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否启用',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_chip_config` (`chip_model`, `config_name`),
  KEY `idx_chip_model` (`chip_model`),
  KEY `idx_is_default` (`is_default`),
  KEY `idx_is_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='芯片配置表';

-- 创建系统日志表
CREATE TABLE IF NOT EXISTS `system_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `log_level` enum('debug','info','warn','error','fatal') NOT NULL DEFAULT 'info' COMMENT '日志级别',
  `module` varchar(50) NOT NULL COMMENT '模块名称',
  `message` text NOT NULL COMMENT '日志消息',
  `context` json DEFAULT NULL COMMENT '上下文信息JSON',
  `user_agent` varchar(255) DEFAULT NULL COMMENT '用户代理',
  `ip_address` varchar(45) DEFAULT NULL COMMENT '客户端IP地址',
  `session_id` varchar(100) DEFAULT NULL COMMENT '会话ID',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_log_level` (`log_level`),
  KEY `idx_module` (`module`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统日志表';

-- 插入默认数据

-- 插入示例芯片配置
INSERT IGNORE INTO `chip_configs` (`chip_model`, `config_name`, `baud_rate`, `protocol`, `flash_size`, `page_size`, `sector_size`, `config_json`, `is_default`) VALUES
('FR801xH', 'default', 115200, 'uart', 1048576, 256, 4096, '{"reset_pin": 2, "boot_pin": 0, "flow_control": false}', 1),
('FR501x', 'default', 115200, 'uart', 524288, 256, 4096, '{"reset_pin": 2, "boot_pin": 0, "flow_control": false}', 1),
('FR508x', 'default', 115200, 'uart', 2097152, 256, 4096, '{"reset_pin": 2, "boot_pin": 0, "flow_control": false}', 1);

-- 创建用于开发测试的示例固件记录
INSERT IGNORE INTO `firmware_files` (`file_name`, `original_name`, `file_path`, `file_size`, `chip_model`, `firmware_version`, `description`, `upload_status`, `is_active`) VALUES
('fr801xh_v1.0.0_demo.bin', 'FR801xH_Demo_v1.0.0.bin', '/firmware/fr801xh_v1.0.0_demo.bin', 65536, 'FR801xH', 'v1.0.0', 'FR801xH演示固件文件', 'completed', 1),
('fr501x_v2.1.0_stable.bin', 'FR501x_Stable_v2.1.0.bin', '/firmware/fr501x_v2.1.0_stable.bin', 32768, 'FR501x', 'v2.1.0', 'FR501x稳定版本固件', 'completed', 1);

-- 创建索引优化查询性能
CREATE INDEX IF NOT EXISTS `idx_burn_records_device_time` ON `burn_records` (`device_id`, `created_at`);
CREATE INDEX IF NOT EXISTS `idx_firmware_files_chip_active` ON `firmware_files` (`chip_model`, `is_active`);
CREATE INDEX IF NOT EXISTS `idx_system_logs_level_time` ON `system_logs` (`log_level`, `created_at`);

-- 重置外键检查
SET FOREIGN_KEY_CHECKS = 1;

-- 输出初始化完成信息
SELECT 'FreqChip数据库初始化完成' as message, NOW() as init_time;