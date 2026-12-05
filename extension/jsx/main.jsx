/*
 * PackAuto - Illustrator 绘制层（ExtendScript / ES3）
 * 依赖 geometry.jsx 暴露的全局 PackAutoGeo。
 * 职责：复用/新建 PA_ 文档、清理旧生成内容、绘制图层、设置画板。
 */
var PackAuto = (function () {
    var MM2PT = 2.834645669291339;
    var DOC_PREFIX = "PA_";
    var lastDoc = null;

    function mm(v) {
        return v * MM2PT;
    }

    function toPt(points) {
        var out = [], i;
        for (i = 0; i < points.length; i++) {
            out.push([mm(points[i][0]), mm(points[i][1])]);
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

    function countPaDocs() {
        var i, n = 0;
        for (i = 0; i < app.documents.length; i++) {
            if (app.documents[i].name.indexOf(DOC_PREFIX) === 0) n++;
        }
        return n;
    }

    function getDoc(calc, forceNew) {
        var i, doc = null;
        if (!forceNew && docAlive()) return lastDoc;
        if (!forceNew) {
            for (i = 0; i < app.documents.length; i++) {
                if (app.documents[i].name.indexOf(DOC_PREFIX) === 0) {
                    doc = app.documents[i];
                    break;
                }
            }
        }
        if (!doc) {
            doc = app.documents.add(DocumentColorSpace.CMYK, mm(calc.artW), mm(calc.artH));
            try { doc.rulerUnits = RulerUnits.Millimeters; } catch (e1) {}
            try { doc.name = DOC_PREFIX + "八边封_" + calc.totalW + "x" + calc.totalH; } catch (e2) {}
        }
        lastDoc = doc;
        return doc;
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

    function addPaths(layer, items, style) {
        var i, p, pts;
        for (i = 0; i < items.length; i++) {
            pts = toPt(items[i].points);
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

    function addLines(layer, lines, style) {
        var i, p;
        for (i = 0; i < lines.length; i++) {
            p = layer.pathItems.add();
            p.setEntirePath([
                [mm(lines[i].x1), mm(lines[i].y1)],
                [mm(lines[i].x2), mm(lines[i].y2)]
            ]);
            p.closed = false;
            p.filled = false;
            p.stroked = true;
            p.strokeWidth = style.width;
            p.strokeColor = style.color;
        }
    }

    function addTexts(layer, texts, color) {
        var i, tf, w, x, y;
        for (i = 0; i < texts.length; i++) {
            tf = layer.textFrames.add();
            tf.contents = texts[i].text;
            try { tf.textRange.characterAttributes.textFont = app.textFonts.getByName("SimHei"); } catch (e1) {
                try { tf.textRange.characterAttributes.textFont = app.textFonts.getByName("ArialMT"); } catch (e2) {}
            }
            tf.textRange.characterAttributes.size = mm(texts[i].size);
            tf.textRange.characterAttributes.fillColor = color;
            w = tf.width;
            x = mm(texts[i].x);
            y = mm(texts[i].y);
            if (texts[i].align === "center") x -= w / 2;
            else if (texts[i].align === "right") x -= w;
            tf.position = [x, y];
        }
    }

    function draw(doc, build) {
        var layers = makeLayers(doc);
        var dielineColor = ink(doc, "Dieline", 0, 100, 0, 0);
        var creaseColor = ink(doc, "Crease", 100, 0, 0, 0);
        var bleedColor = ink(doc, "Bleed", 100, 0, 100, 0);
        var black = cmyk(0, 0, 0, 100);

        addPaths(layers.dieline, build.layers.dieline, { width: 1.417, color: dielineColor, dashes: [] });
        addPaths(layers.crease, build.layers.crease, { width: 1.0, color: creaseColor, dashes: [3, 2] });
        addPaths(layers.bleed, build.layers.bleed, { width: 1.0, color: bleedColor, dashes: [3, 2] });
        addLines(layers.annotation, build.layers.annotation.lines, { width: 0.5, color: black });
        addTexts(layers.annotation, build.layers.annotation.texts, black);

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
            var build = PackAutoGeo.build(params);
            result.warnings = build.warnings || [];
            if (!build.ok) {
                result.errors = build.errors || [];
                return encodeURIComponent(JSON.stringify(result));
            }
            var doc = getDoc(build.calc, forceNew === "1" || forceNew === true);
            clean(doc);
            draw(doc, build);
            result.ok = true;
            result.docName = doc.name;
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
