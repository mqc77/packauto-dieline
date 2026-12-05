#!/usr/bin/env node
/*
 * 构建 Windows 安装包：
 * 1. 复制 extension/ 到 dist/extension/，给 .jsx 加 UTF-8 BOM（ExtendScript 中文兼容）
 * 2. 调用 makensis 编译 installer/packauto.nsi
 * 运行：node tools/build_dist.js
 */
"use strict";

var fs = require("fs");
var path = require("path");
var child = require("child_process");

var root = path.resolve(__dirname, "..");
var srcExt = path.join(root, "extension");
var dist = path.join(root, "dist");
var distExt = path.join(dist, "extension");
var BOM = Buffer.from([0xEF, 0xBB, 0xBF]);

// 所有文件操作必须落在指定根目录内
function assertInside(base, target) {
    var rel = path.relative(base, target);
    if (rel && (rel.indexOf("..") === 0 || path.isAbsolute(rel))) {
        throw new Error("路径越界：" + target);
    }
}

function rmTree(p) {
    assertInside(dist, p);
    if (!fs.existsSync(p)) return;
    var stat = fs.statSync(p);
    if (stat.isDirectory()) {
        fs.readdirSync(p).forEach(function (name) {
            rmTree(path.join(p, name));
        });
        fs.rmdirSync(p);
    } else {
        fs.unlinkSync(p);
    }
}

function copyTree(src, dst) {
    assertInside(srcExt, src);
    assertInside(distExt, dst);
    fs.mkdirSync(dst, { recursive: true });
    fs.readdirSync(src).forEach(function (name) {
        // 跳过 .DS_Store、.mimosa 等隐藏文件/目录，避免打进安装包
        if (name.charAt(0) === ".") return;
        var s = path.join(src, name);
        var d = path.join(dst, name);
        if (fs.statSync(s).isDirectory()) {
            copyTree(s, d);
        } else {
            var buf = fs.readFileSync(s);
            if (name.slice(-4) === ".jsx") {
                buf = Buffer.concat([BOM, buf]);
            }
            fs.writeFileSync(d, buf);
        }
    });
}

rmTree(dist);
copyTree(srcExt, distExt);
console.log("已复制扩展并写入 BOM：" + distExt);

// 固定可执行程序与固定脚本参数，不读取外部输入
try {
    child.execFileSync("makensis", ["installer/packauto.nsi"], { cwd: root, stdio: "inherit" });
    console.log("安装包已生成：" + path.join(dist, "PackAuto-Setup-1.0.0.exe"));
} catch (e) {
    console.error("makensis 编译失败：" + e.message);
    process.exit(1);
}
