#!/usr/bin/env node
/*
 * 用几何引擎渲染一张八边封展开图预览（SVG），用于 README。
 * 运行：node tools/render_preview.js
 */
"use strict";

var fs = require("fs");
var path = require("path");
var geo = require("../extension/jsx/geometry.jsx");

var root = path.resolve(__dirname, "..");
var outDir = path.join(root, "docs", "assets");
var outFile = path.join(outDir, "preview.svg");

function assertInside(base, target) {
    var rel = path.relative(base, target);
    if (rel && (rel.indexOf("..") === 0 || path.isAbsolute(rel))) {
        throw new Error("路径越界：" + target);
    }
}

function toPoly(item, artH) {
    var pts = item.points.map(function (p) {
        return p[0].toFixed(2) + "," + (artH - p[1]).toFixed(2);
    });
    return (item.closed ? "polygon" : "polyline") + ":" + pts.join(" ");
}

function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function toText(t, artH) {
    var anchor = t.align === "center" ? "middle" : (t.align === "right" ? "end" : "start");
    return '<text x="' + t.x.toFixed(2) + '" y="' + (artH - t.y).toFixed(2) +
        '" font-size="' + t.size + '" font-family="Microsoft YaHei, PingFang SC, sans-serif"' +
        ' text-anchor="' + anchor + '" fill="#222">' + esc(t.text) + "</text>";
}

var r = geo.build({});
if (!r.ok) {
    throw new Error(r.errors.join("; "));
}

var artW = r.calc.artW;
var artH = r.calc.artH;
var vb = [-30, -34, artW + 60, artH + 58];

var parts = [];
parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(" ") + '" width="1200">');
parts.push('<rect x="' + vb[0] + '" y="' + vb[1] + '" width="' + vb[2] + '" height="' + vb[3] + '" fill="#ffffff"/>');

r.layers.bleed.forEach(function (item) {
    var p = toPoly(item, artH);
    parts.push("<" + p.split(":")[0] + ' points="' + p.split(":")[1] +
        '" fill="none" stroke="#2e9e5b" stroke-width="0.2" stroke-dasharray="1.5,1"/>');
});

r.layers.dieline.forEach(function (item, i) {
    var p = toPoly(item, artH);
    var tag = p.split(":")[0];
    var width = i < 5 ? 0.4 : (item.closed ? 0.32 : 0.22);
    parts.push("<" + tag + ' points="' + p.split(":")[1] +
        '" fill="none" stroke="#e0007a" stroke-width="' + width + '"/>');
});

r.layers.annotation.lines.forEach(function (l) {
    parts.push('<line x1="' + l.x1 + '" y1="' + (artH - l.y1) + '" x2="' + l.x2 + '" y2="' +
        (artH - l.y2) + '" stroke="#666" stroke-width="0.15"/>');
});
r.layers.annotation.texts.forEach(function (t) {
    parts.push(toText(t, artH));
});

parts.push("</svg>");

fs.mkdirSync(outDir, { recursive: true });
assertInside(outDir, outFile);
fs.writeFileSync(outFile, parts.join("\n"), "utf8");
console.log("已生成 " + outFile + "（画板 " + artW + "×" + artH + " mm）");
