# 开发源码与交接资料

[在线研究工作台](https://stitit.github.io/delisting-radar-demo/) · [下载完整开发包](radar-st-source-20261208.zip) · [文件校验清单](SOURCE_MANIFEST.json)

本包同步 2026-12-08 的 201 家 ST／*ST 版本，依据网站提交 `5a23d1a97e53ccb5c9ab0b80b758277096cd3e0b`。网站根目录仍是 GitHub Pages 发布入口。

解压后 `radar_st_pages/` 包含：

- `site/`：可编辑前端及当前公开数据，支持本地预览。
- `scripts/`：导出、逐条对账、查询测试、打包和旧版前端转换工具。
- `config/`：全量 ST 选择条件及预测目标定义；自动评分/模型执行保持关闭。
- `docs/`：逐来源对账、逐公司覆盖、剩余问题、1,628 项测试结果、验收和原网站发布记录。
- `reference_mica/`：转换工具需要的旧入口及脚本。

```powershell
cd radar_st_pages
node scripts/test_st.cjs
python scripts/package_site.py
python -m http.server 8789 --bind 127.0.0.1 --directory deploy
```

预览打开 http://127.0.0.1:8789 。重新从源库导出需要已有 demo.sqlite 和 radar.sqlite，命令见包内 README；原数据库、PDF、运行日志及账号配置没有加入本开发包。

数据边界：201 家来自 2026-10-09 的历史名单，含 1,840 条财务、5,510 个事件、8,096 份文档索引、11,917 条关联和 944 段页首节选。2,956 份文档披露日期待核；近期公告与日线尚未接入。已发布并不意味着源内容全部核验通过。

后续优先更新官方名单与近期公告，核验财务口径和日期，再接入实验室 SQL 服务。没有上线模型预测或实时自动评分。
