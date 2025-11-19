#!/usr/bin/env node

/**
 * 数据库连接测试脚本
 * 用于验证WSL2环境下的数据库连接
 */

const mysql = require('mysql2/promise');

// 数据库配置
const dbConfig = {
  host: 'localhost',
  port: 3307,
  user: 'freqchip_user',
  password: 'freqchip_dev_2024',
  database: 'freqchip_burn',
  charset: 'utf8mb4'
};

async function testDatabaseConnection() {
  let connection;

  try {
    console.log('🔍 Testing database connection...');
    console.log(`📍 Host: ${dbConfig.host}:${dbConfig.port}`);
    console.log(`🗄️  Database: ${dbConfig.database}`);
    console.log(`👤 User: ${dbConfig.user}`);

    // 建立连接
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ Database connection established');

    // 测试基本查询
    console.log('🔍 Testing basic query...');
    const [rows] = await connection.execute('SELECT 1 as test_value');
    console.log('✅ Basic query successful:', rows[0]);

    // 检查数据库和表
    console.log('🔍 Checking database tables...');
    const [tables] = await connection.execute('SHOW TABLES');
    console.log('✅ Tables found:', tables.map(t => Object.values(t)[0]));

    // 测试数据插入
    console.log('🔍 Testing data insertion...');
    const [insertResult] = await connection.execute(
      'INSERT INTO system_logs (log_level, module, message) VALUES (?, ?, ?)',
      ['info', 'test', 'Database connection test from WSL2']
    );
    console.log('✅ Data insertion successful, ID:', insertResult.insertId);

    // 测试数据查询
    console.log('🔍 Testing data query...');
    const [logs] = await connection.execute(
      'SELECT * FROM system_logs WHERE id = ?',
      [insertResult.insertId]
    );
    console.log('✅ Data query successful:', logs[0]);

    // 清理测试数据
    await connection.execute(
      'DELETE FROM system_logs WHERE id = ?',
      [insertResult.insertId]
    );
    console.log('✅ Test data cleaned up');

    console.log('\n🎉 All database tests passed!');
    console.log('✅ WSL2 database connection is working correctly');

  } catch (error) {
    console.error('❌ Database connection test failed:', error.message);
    console.error('Error details:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('🔌 Database connection closed');
    }
  }
}

// 测试Sequelize连接
async function testSequelizeConnection() {
  try {
    console.log('\n🔍 Testing Sequelize ORM connection...');

    const { Sequelize } = require('sequelize');

    const sequelize = new Sequelize(
      dbConfig.database,
      dbConfig.user,
      dbConfig.password,
      {
        host: dbConfig.host,
        port: dbConfig.port,
        dialect: 'mysql',
        logging: false
      }
    );

    await sequelize.authenticate();
    console.log('✅ Sequelize connection established');

    // 测试查询
    const [results, metadata] = await sequelize.query('SELECT NOW() as current_time');
    console.log('✅ Sequelize query successful:', results[0]);

    await sequelize.close();
    console.log('✅ Sequelize connection closed');

  } catch (error) {
    console.error('❌ Sequelize connection test failed:', error.message);
    process.exit(1);
  }
}

// 主函数
async function main() {
  console.log('🚀 FreqChip Database Connection Test');
  console.log('=====================================');
  console.log('🐧 Running in WSL2 environment');
  console.log('');

  await testDatabaseConnection();
  await testSequelizeConnection();

  console.log('\n🎉 All tests completed successfully!');
  console.log('📋 Connection Information:');
  console.log(`   - Host: ${dbConfig.host}:${dbConfig.port}`);
  console.log(`   - Database: ${dbConfig.database}`);
  console.log(`   - User: ${dbConfig.user}`);
  console.log(`   - Charset: ${dbConfig.charset}`);
}

// 运行测试
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Test failed:', error);
    process.exit(1);
  });
}

module.exports = { testDatabaseConnection, testSequelizeConnection };