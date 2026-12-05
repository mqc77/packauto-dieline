#!/usr/bin/env node
/*
 * 几何引擎回归测试（Mac/Node 可跑，不需要 Illustrator）
 * 运行：node tools/test_geometry.js
 */
"use strict";

var assert = require("assert");
var geo = require("../extension/jsx/geometry.jsx");

function bbox(item) {
    var pts = item.points, xs = [], ys = [], i;
    for (i = 0; i < pts.length; i++) {
        xs.push(pts[i][0]);
        ys.push(pts[i][1]);
    }
    return {
        x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs),
        y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys),
        w: Math.max.apply(null, xs) - Math.min.apply(null, xs),
        h: Math.max.apply(null, ys) - Math.min.apply(null, ys)
    };
}

function near(a, b, tol) {
    assert.ok(Math.abs(a - b) <= (tol || 0.05), "期望 " + b + "，实际 " + a);
}

function findBox(list, w, h) {
    var i, b;
    for (i = 0; i < list.length; i++) {
        b = bbox(list[i]);
        if (Math.abs(b.w - w) < 0.1 && Math.abs(b.h - h) < 0.1) return b;
    }
    return null;
}

var r = geo.build({});
assert.strictEqual(r.ok, true, r.errors.join("; "));

// 总体尺寸：刀模 420x340，画板 429x349（K=4.5）
near(r.calc.totalW, 420);
near(r.calc.totalH, 340);
near(r.calc.artW, 429);
near(r.calc.artH, 349);
near(r.calc.sideH, 196.5);

// 前片 135x265，位于 (79.5, 79.5)
var front = findBox(r.layers.dieline, 135, 265);
assert.ok(front, "未找到 135x265 前片轮廓");
near(front.x0, 79.5);
near(front.y0, 79.5);
near(front.w, 135);
near(front.h, 265);

// 后片 135x265，位于 (289.5, 79.5)
var back = null, i, b;
for (i = 0; i < r.layers.dieline.length; i++) {
    b = bbox(r.layers.dieline[i]);
    if (Math.abs(b.w - 135) < 0.1 && Math.abs(b.h - 265) < 0.1 && Math.abs(b.x0 - 289.5) < 0.1) back = b;
}
assert.ok(back, "未找到 289.5 处的后片轮廓");

// 侧片 75x196.5
var side = findBox(r.layers.dieline, 75, 196.5);
assert.ok(side, "未找到 75x196.5 侧片轮廓");
near(side.x0, 4.5);
near(side.y0, 79.5);

// 底片 135x75，位于 (79.5, 4.5)
var bottom = null;
for (i = 0; i < r.layers.dieline.length; i++) {
    b = bbox(r.layers.dieline[i]);
    if (Math.abs(b.w - 135) < 0.1 && Math.abs(b.h - 75) < 0.1) bottom = b;
}
assert.ok(bottom, "未找到 135x75 底片轮廓");
near(bottom.x0, 79.5);
near(bottom.y0, 4.5);

// 闭合路径应为 5 外轮廓 + 5 封边内框 + 2 提手孔 = 12；拉链横线 6 条
var closedCount = 0, openCount = 0;
for (i = 0; i < r.layers.dieline.length; i++) {
    if (r.layers.dieline[i].closed) closedCount++; else openCount++;
}
assert.strictEqual(closedCount, 12, "闭合路径数量不符");
assert.strictEqual(openCount, 6, "拉链区横线数量不符");

// 出血边界 = 画板矩形
var bleed = bbox(r.layers.bleed[0]);
near(bleed.w, 429);
near(bleed.h, 349);

// trim 布局（当前文档 / 设计完再出血）：刀模贴画板左下角，出血线在画板外
var trim = geo.build({ layout: "trim" });
assert.strictEqual(trim.ok, true);
near(trim.calc.totalW, 420);
near(trim.calc.totalH, 340);
near(trim.calc.bodyX, 0);
near(trim.calc.bodyY, 75);
near(trim.calc.frontX, 75);
near(trim.calc.sideH, 196.5);
var trimFront = findBox(trim.layers.dieline, 135, 265);
assert.ok(trimFront, "trim 布局未找到前片");
near(trimFront.x0, 75);
near(trimFront.y0, 75);
var trimBottom = null;
for (i = 0; i < trim.layers.dieline.length; i++) {
    b = bbox(trim.layers.dieline[i]);
    if (Math.abs(b.w - 135) < 0.1 && Math.abs(b.h - 75) < 0.1) trimBottom = b;
}
assert.ok(trimBottom, "trim 布局未找到底片");
near(trimBottom.x0, 75);
near(trimBottom.y0, 0);
var trimBleed = bbox(trim.layers.bleed[0]);
near(trimBleed.x0, -4.5);
near(trimBleed.y0, -4.5);
near(trimBleed.w, 429);
near(trimBleed.h, 349);

// 参数校验：B != D 给出警告
var warn = geo.build({ B: 70 });
assert.strictEqual(warn.ok, true);
assert.ok(warn.warnings.length > 0, "B≠D 应产生警告");

// 参数校验：非法封边报错
var bad = geo.build({ S: 70 });
assert.strictEqual(bad.ok, false);
assert.ok(bad.errors.length > 0);

// 自定义规格：270x380 成品 + 90 侧深/底深
var custom = geo.build({ W: 270, Hd: 380, D: 90, B: 90, K: 4.5 });
assert.strictEqual(custom.ok, true);
near(custom.calc.totalW, 720);
near(custom.calc.totalH, 470);
near(custom.calc.artW, 729);
near(custom.calc.artH, 479);

console.log("全部通过：默认样本 + 参数校验 + 自定义规格");
console.log("默认计算值：", JSON.stringify(r.calc));
