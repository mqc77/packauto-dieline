/*
 * PackAuto - Illustrator 绘制层（ExtendScript / ES3）
 * 依赖 geometry.jsx 暴露的全局 PackAutoGeo。
 * 职责：复用/新建 PA_ 文档、清理旧生成内容、绘制图层、设置画板。
 */

// ExtendScript（AI 2021 及更早）没有原生 JSON，这里补一个最小实现。
// 数据只来自本扩展面板，结构限定为对象/数组/数字/布尔/字符串/null。
if (typeof JSON === "undefined") {
    var JSON = {};
}
if (typeof JSON.parse !== "function") {
    // 递归下降解析，不用 eval；仅接受面板传来的对象/数组结构
    JSON.parse = function (text) {
        var s = String(text), i = 0;

        function fail(msg) {
            throw new SyntaxError("JSON.parse: " + msg + " at " + i);
        }

        function skip() {
            while (i < s.length && /\s/.test(s.charAt(i))) i++;
        }

        function parseString() {
            var out = "", c, hex;
            i++;
            while (i < s.length) {
                c = s.charAt(i++);
                if (c === "\"") return out;
                if (c !== "\\") {
                    out += c;
                    continue;
                }
                c = s.charAt(i++);
                if (c === "\"") out += "\"";
                else if (c === "\\") out += "\\";
                else if (c === "/") out += "/";
                else if (c === "b") out += "\b";
                else if (c === "f") out += "\f";
                else if (c === "n") out += "\n";
                else if (c === "r") out += "\r";
                else if (c === "t") out += "\t";
                else if (c === "u") {
                    hex = s.substr(i, 4);
                    i += 4;
                    out += String.fromCharCode(parseInt(hex, 16));
                } else {
                    fail("非法转义");
                }
            }
            fail("字符串未闭合");
        }

        function parseNumber() {
            var start = i, c;
            if (s.charAt(i) === "-") i++;
            while (i < s.length) {
                c = s.charAt(i);
                if (c >= "0" && c <= "9") i++;
                else break;
            }
            if (s.charAt(i) === ".") {
                i++;
                while (i < s.length && s.charAt(i) >= "0" && s.charAt(i) <= "9") i++;
            }
            if (s.charAt(i) === "e" || s.charAt(i) === "E") {
                i++;
                if (s.charAt(i) === "+" || s.charAt(i) === "-") i++;
                while (i < s.length && s.charAt(i) >= "0" && s.charAt(i) <= "9") i++;
            }
            var n = Number(s.substring(start, i));
            if (!isFinite(n)) fail("非法数字");
            return n;
        }

        function parseValue() {
            var c;
            skip();
            c = s.charAt(i);
            if (c === "{") return parseObject();
            if (c === "[") return parseArray();
            if (c === "\"") return parseString();
            if (c === "t") { i += 4; return true; }
            if (c === "f") { i += 5; return false; }
            if (c === "n") { i += 4; return null; }
            return parseNumber();
        }

        function parseObject() {
            var obj = {}, key, c;
            i++;
            skip();
            if (s.charAt(i) === "}") { i++; return obj; }
            while (true) {
                skip();
                if (s.charAt(i) !== "\"") fail("对象键必须是字符串");
                key = parseString();
                skip();
                if (s.charAt(i) !== ":") fail("缺少冒号");
                i++;
                obj[key] = parseValue();
                skip();
                c = s.charAt(i);
                if (c === ",") { i++; continue; }
                if (c === "}") { i++; return obj; }
                fail("对象未闭合");
            }
        }

        function parseArray() {
            var arr = [], c;
            i++;
            skip();
            if (s.charAt(i) === "]") { i++; return arr; }
            while (true) {
                arr.push(parseValue());
                skip();
                c = s.charAt(i);
                if (c === ",") { i++; continue; }
                if (c === "]") { i++; return arr; }
                fail("数组未闭合");
            }
        }

        var result = parseValue();
        skip();
        if (i < s.length) fail("多余字符");
        return result;
    };
}
if (typeof JSON.stringify !== "function") {
    JSON.stringify = function (value) {
        var quote = function (s) {
            var out = "\"", i, c, code, hex;
            for (i = 0; i < s.length; i++) {
                c = s.charAt(i);
                code = s.charCodeAt(i);
                if (c === "\"") out += "\\\"";
                else if (c === "\\") out += "\\\\";
                else if (c === "\n") out += "\\n";
                else if (c === "\r") out += "\\r";
                else if (c === "\t") out += "\\t";
                else if (c === "\b") out += "\\b";
                else if (c === "\f") out += "\\f";
                else if (code < 32) {
                    hex = code.toString(16);
                    while (hex.length < 4) hex = "0" + hex;
                    out += "\\u" + hex;
                } else out += c;
            }
            return out + "\"";
        };
        var encode = function (v) {
            var t = typeof v, out, i, k, n, arr;
            if (v === null) return "null";
            if (t === "number") return isFinite(v) ? String(v) : "null";
            if (t === "boolean") return v ? "true" : "false";
            if (t === "string") return quote(v);
            if (t === "object") {
                if (v instanceof Array || Object.prototype.toString.call(v) === "[object Array]") {
                    out = [];
                    for (i = 0; i < v.length; i++) out.push(encode(v[i]));
                    return "[" + out.join(",") + "]";
                }
                out = [];
                for (k in v) {
                    if (v.hasOwnProperty(k) && typeof v[k] !== "undefined" && typeof v[k] !== "function") {
                        out.push(quote(k) + ":" + encode(v[k]));
                    }
                }
                return "{" + out.join(",") + "}";
            }
            return "null";
        };
        return encode(value);
    };
}

var PackAuto = (function () {
    var MM2PT = 2.834645669291339;
    var DOC_PREFIX = "PA_";
    var lastDoc = null;

    function mm(v) {
        return v * MM2PT;
    }

    function toPt(points, off) {
        var out = [], i, ox = off ? off.x : 0, oy = off ? off.y : 0;
        for (i = 0; i < points.length; i++) {
            out.push([ox + mm(points[i][0]), oy + mm(points[i][1])]);
        }
        return out;
    }

    function cmyk(c, m, y, k) {
        var col = new CMYKColor();
        col.cyan = c;
        col.magenta = m;
        col.yellow = y;
        col.black = k;
        return col;
    }

    // 优先使用专色；创建失败或同名已存在时回退
    function ink(doc, name, c, m, y, k) {
        var spots, i, spot, sc;
        try {
            spots = doc.spots;
            for (i = 0; i < spots.length; i++) {
                if (spots[i].name === name) {
                    sc = new SpotColor();
                    sc.spot = spots[i];
                    sc.tint = 100;
                    return sc;
                }
            }
            spot = spots.add();
            spot.name = name;
            spot.color = cmyk(c, m, y, k);
            sc = new SpotColor();
            sc.spot = spot;
            sc.tint = 100;
            return sc;
        } catch (e) {
            return cmyk(c, m, y, k);
        }
    }

    function docAlive() {
        if (!lastDoc) return false;
        try {
            lastDoc.name;
            return true;
        } catch (e) {
            lastDoc = null;
            return false;
        }
    }

    // AI 的 Document.name 是只读的，新建文档无法改名；
    // 因此除了名称前缀，再用 PA_ 图层作为“本扩展生成的文档”的标记。
    function isPaDoc(doc) {
        var i;
        try {
            if (doc.name.indexOf(DOC_PREFIX) === 0) return true;
            for (i = 0; i < doc.layers.length; i++) {
                if (doc.layers[i].name === "PA_Artwork" || doc.layers[i].name === "PA_Dieline") {
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }

    function countPaDocs() {
        var i, n = 0;
        for (i = 0; i < app.documents.length; i++) {
            if (isPaDoc(app.documents[i])) n++;
        }
        return n;
    }

    function createDoc(calc) {
        var doc = app.documents.add(DocumentColorSpace.CMYK, mm(calc.artW), mm(calc.artH));
        try { doc.rulerUnits = RulerUnits.Millimeters; } catch (e1) {}
        try { doc.name = DOC_PREFIX + "八边封_" + calc.totalW + "x" + calc.totalH; } catch (e2) {}
        lastDoc = doc;
        return doc;
    }

    function getPaDoc(calc) {
        var i;
        if (docAlive()) return lastDoc;
        for (i = 0; i < app.documents.length; i++) {
            if (isPaDoc(app.documents[i])) {
                lastDoc = app.documents[i];
                return lastDoc;
            }
        }
        return createDoc(calc);
    }

    function resolveDoc(calc, forceNew, target) {
        if (forceNew) return createDoc(calc);
        if (target === "current" && app.documents.length > 0) {
            lastDoc = app.activeDocument;
            return lastDoc;
        }
        return getPaDoc(calc);
    }

    // 当前文档的画板：left/bottom 为文档坐标（pt），w/h 为 mm
    function artboardInfo(doc) {
        var idx, ab;
        try {
            idx = doc.artboards.getActiveArtboardIndex();
            ab = doc.artboards[idx].artboardRect;
            return {
                left: ab[0],
                bottom: ab[3],
                w: (ab[2] - ab[0]) / MM2PT,
                h: (ab[1] - ab[3]) / MM2PT
            };
        } catch (e) {
            return { left: 0, bottom: 0, w: 0, h: 0 };
        }
    }

    // 扫描非 PA_ 图层上闭合路径的联合外框（pt），用于自动对齐现有刀模。
    // unfilledOnly=true 时只看未填充轮廓（正常刀模线），避免设计稿色块撑大外框。
    function scanDieBounds(doc, unfilledOnly) {
        var left = 0, top = 0, right = 0, bottom = 0, count = 0;

        function take(it) {
            var b;
            try {
                if (!it.closed) return;
                if (unfilledOnly && it.filled) return;
                b = it.geometricBounds; // [left, top, right, bottom]
                if (count === 0) {
                    left = b[0]; top = b[1]; right = b[2]; bottom = b[3];
                } else {
                    if (b[0] < left) left = b[0];
                    if (b[1] > top) top = b[1];
                    if (b[2] > right) right = b[2];
                    if (b[3] < bottom) bottom = b[3];
                }
                count++;
            } catch (e) {}
        }

        function walk(items) {
            var i, it;
            for (i = 0; i < items.length; i++) {
                it = items[i];
                try {
                    if (it.typename === "GroupItem") walk(it.pageItems);
                    else if (it.typename === "CompoundPathItem") walk(it.pathItems);
                    else if (it.typename === "PathItem") take(it);
                } catch (e) {}
            }
        }

        var li, lyr;
        for (li = 0; li < doc.layers.length; li++) {
            lyr = doc.layers[li];
            if (lyr.name.indexOf(DOC_PREFIX) === 0) continue;
            try { walk(lyr.pageItems); } catch (e2) {}
        }

        if (count === 0) return null;
        return {
            left: left, top: top, right: right, bottom: bottom,
            w: (right - left) / MM2PT,
            h: (top - bottom) / MM2PT,
            count: count
        };
    }

    function clean(doc) {
        var i, lyr;
        for (i = doc.layers.length - 1; i >= 0; i--) {
            lyr = doc.layers[i];
            // PA_Artwork 是留给设计稿的图层，重绘时必须保留
            if (lyr.name.indexOf(DOC_PREFIX) === 0 && lyr.name !== "PA_Artwork") {
                try { if (lyr.locked) lyr.locked = false; } catch (e) {}
                lyr.remove();
            }
        }
    }

    function getLayer(doc, name) {
        var i;
        for (i = 0; i < doc.layers.length; i++) {
            if (doc.layers[i].name === name) return doc.layers[i];
        }
        return null;
    }

    function makeLayers(doc) {
        var artwork = getLayer(doc, "PA_Artwork");
        if (!artwork) {
            artwork = doc.layers.add();
            artwork.name = "PA_Artwork";
        }
        var dieline = doc.layers.add();
        dieline.name = "PA_Dieline";
        var crease = doc.layers.add();
        crease.name = "PA_Crease";
        var bleed = doc.layers.add();
        bleed.name = "PA_Bleed";
        var annotation = doc.layers.add();
        annotation.name = "PA_Annotation";
        try { artwork.zOrder(ZOrderMethod.SENDTOBACK); } catch (e) {}
        return { artwork: artwork, dieline: dieline, crease: crease, bleed: bleed, annotation: annotation };
    }

    function addPaths(layer, items, style, off) {
        var i, p, pts;
        for (i = 0; i < items.length; i++) {
            pts = toPt(items[i].points, off);
            if (pts.length < 2) continue;
            p = layer.pathItems.add();
            p.setEntirePath(pts);
            p.closed = !!items[i].closed;
            p.filled = false;
            p.stroked = true;
            p.strokeWidth = style.width;
            p.strokeColor = style.color;
            if (style.dashes && style.dashes.length > 0) p.strokeDashes = style.dashes;
        }
    }

    function addLines(layer, lines, style, off) {
        var i, p, ox = off ? off.x : 0, oy = off ? off.y : 0;
        for (i = 0; i < lines.length; i++) {
            p = layer.pathItems.add();
            p.setEntirePath([
                [ox + mm(lines[i].x1), oy + mm(lines[i].y1)],
                [ox + mm(lines[i].x2), oy + mm(lines[i].y2)]
            ]);
            p.closed = false;
            p.filled = false;
            p.stroked = true;
            p.strokeWidth = style.width;
            p.strokeColor = style.color;
        }
    }

    function addTexts(layer, texts, color, off) {
        var i, tf, w, x, y, ox = off ? off.x : 0, oy = off ? off.y : 0;
        for (i = 0; i < texts.length; i++) {
            tf = layer.textFrames.add();
            tf.contents = texts[i].text;
            try { tf.textRange.characterAttributes.textFont = app.textFonts.getByName("SimHei"); } catch (e1) {
                try { tf.textRange.characterAttributes.textFont = app.textFonts.getByName("ArialMT"); } catch (e2) {}
            }
            tf.textRange.characterAttributes.size = mm(texts[i].size);
            tf.textRange.characterAttributes.fillColor = color;
            w = tf.width;
            x = ox + mm(texts[i].x);
            y = oy + mm(texts[i].y);
            if (texts[i].align === "center") x -= w / 2;
            else if (texts[i].align === "right") x -= w;
            tf.position = [x, y];
        }
    }

    function draw(doc, build, off) {
        var layers = makeLayers(doc);
        var dielineColor = ink(doc, "Dieline", 0, 100, 0, 0);
        var creaseColor = ink(doc, "Crease", 100, 0, 0, 0);
        var bleedColor = ink(doc, "Bleed", 100, 0, 100, 0);
        var black = cmyk(0, 0, 0, 100);

        addPaths(layers.dieline, build.layers.dieline, { width: 1.417, color: dielineColor, dashes: [] }, off);
        addPaths(layers.crease, build.layers.crease, { width: 1.0, color: creaseColor, dashes: [3, 2] }, off);
        addPaths(layers.bleed, build.layers.bleed, { width: 1.0, color: bleedColor, dashes: [3, 2] }, off);
        addLines(layers.annotation, build.layers.annotation.lines, { width: 0.5, color: black }, off);
        addTexts(layers.annotation, build.layers.annotation.texts, black, off);

        // 生成内容锁定，避免误改；PA_Artwork 留给设计稿
        try { layers.dieline.locked = true; } catch (e3) {}
        try { layers.bleed.locked = true; } catch (e4) {}
        try { layers.annotation.locked = true; } catch (e5) {}
    }

    /*
     * paramsJson: JSON 字符串（由面板 encodeURIComponent 编码传入并已解码）
     * forceNew: 传 "1" 时强制新建文档
     * 返回 encodeURIComponent 后的 JSON 字符串，面板负责 decode
     */
    function update(paramsJson, forceNew) {
        var result = { ok: false, errors: [], warnings: [] };
        try {
            var params = {};
            if (paramsJson) {
                params = (typeof paramsJson === "string") ? JSON.parse(paramsJson) : paramsJson;
            }
            var target = params.target === "new" ? "new" : "current";
            var force = forceNew === "1" || forceNew === true;
            var off = { x: 0, y: 0 };

            // 专用 PA 文档：刀模内缩 K，画板含出血；
            // 当前文档：默认按设计稿（刀模尺寸）对齐，出血线画在刀模外。
            params.layout = "bleed";
            var build = PackAutoGeo.build(params);
            if (!build.ok) {
                result.errors = build.errors || [];
                result.warnings = build.warnings || [];
                return encodeURIComponent(JSON.stringify(result));
            }

            var align = "artboard";
            var doc;
            if (!force && target === "current" && app.documents.length > 0) {
                doc = app.activeDocument;
                lastDoc = doc;
                var ab = artboardInfo(doc);
                off = { x: ab.left, y: ab.bottom };

                // 优先对齐现有刀模外框：先用未填充闭合路径，匹配失败再看全部闭合路径
                var die = scanDieBounds(doc, true);
                var dieMatch = !!die &&
                    Math.abs(die.w - build.calc.totalW) <= 1 &&
                    Math.abs(die.h - build.calc.totalH) <= 1;
                var bleedMatch = !!die &&
                    Math.abs(die.w - build.calc.artW) <= 1 &&
                    Math.abs(die.h - build.calc.artH) <= 1;
                if (!dieMatch && !bleedMatch) {
                    die = scanDieBounds(doc, false);
                    dieMatch = !!die &&
                        Math.abs(die.w - build.calc.totalW) <= 1 &&
                        Math.abs(die.h - build.calc.totalH) <= 1;
                    bleedMatch = !!die &&
                        Math.abs(die.w - build.calc.artW) <= 1 &&
                        Math.abs(die.h - build.calc.artH) <= 1;
                }

                if (dieMatch || bleedMatch) {
                    params.layout = (bleedMatch && !dieMatch) ? "bleed" : "trim";
                    build = PackAutoGeo.build(params);
                    off = { x: die.left, y: die.bottom };
                    align = "die";
                } else {
                    // 没有可匹配的现有刀模，退回按画板对齐
                    var bleedSized = ab.w > 0 &&
                        Math.abs(ab.w - build.calc.artW) <= 1 &&
                        Math.abs(ab.h - build.calc.artH) <= 1;
                    if (!bleedSized) {
                        params.layout = "trim";
                        build = PackAutoGeo.build(params);
                    }
                    var trimSized = ab.w > 0 &&
                        Math.abs(ab.w - build.calc.totalW) <= 1 &&
                        Math.abs(ab.h - build.calc.totalH) <= 1;
                    if (ab.w > 0 && !bleedSized && !trimSized) {
                        build.warnings.push("未找到与刀模 " + build.calc.totalW + "×" + build.calc.totalH +
                            "mm 同尺寸的现有轮廓，已按画板左下角对齐");
                    }
                }
            } else {
                doc = resolveDoc(build.calc, force, target);
            }

            result.warnings = build.warnings || [];
            clean(doc);
            draw(doc, build, off);
            result.ok = true;
            result.docName = doc.name;
            result.target = target;
            result.layout = params.layout;
            result.align = align;
            result.calc = build.calc;
            result.params = build.params;
            result.counts = {
                dieline: build.layers.dieline.length,
                crease: build.layers.crease.length,
                bleed: build.layers.bleed.length
            };
        } catch (e) {
            result.ok = false;
            result.errors = ["生成失败：" + (e.message || e)];
        }
        return encodeURIComponent(JSON.stringify(result));
    }

    function newDoc() {
        lastDoc = null;
        return encodeURIComponent(JSON.stringify({ ok: true }));
    }

    function info() {
        var doc = docAlive() ? lastDoc : null;
        return encodeURIComponent(JSON.stringify({
            ok: true,
            docName: doc ? doc.name : "",
            paDocs: countPaDocs()
        }));
    }

    return { update: update, newDoc: newDoc, info: info };
})();
