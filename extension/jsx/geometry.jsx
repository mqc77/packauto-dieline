/*
 * 八边封袋展开几何引擎（纯 ES3）
 * 可在 Illustrator ExtendScript 与 Node 中运行，不依赖任何宿主 API。
 * 输出坐标单位：mm，原点为画板左下角，y 轴向上。
 * 几何口径见 docs/params.md（基于样本 261204蛋白粉135x260+751kg.ai 实测）。
 */
var PackAutoGeo = (function () {
    var VERSION = "1.0.0";

    // 默认值对应样本规格：135x265 刀模高，侧深=底深 75，封边内缩 10
    var DEFAULTS = {
        W: 135,      // 前/后片宽（含立封）
        Hd: 265,     // 袋身刀模高（含顶部封口余量）
        D: 75,       // 侧片宽（含封边）
        B: 75,       // 底片高（含封边），应等于 D
        S: 10,       // 封边内缩宽
        X: 68.5,     // 侧片顶部下移量（拉链/上开口区）
        Z: 12,       // 拉链区高
        G: 0,        // 袋身与底片间距
        R: 3,        // 前/后片圆角
        K: 4.5,      // 四周出血
        handle: true,
        handleW: 70,
        handleH: 20,
        handleTop: 10
    };

    function isNum(v) {
        return typeof v === "number" && isFinite(v);
    }

    function toNum(v, d) {
        if (isNum(v)) return v;
        if (typeof v === "string" && v !== "") {
            var n = parseFloat(v);
            if (isFinite(n)) return n;
        }
        return d;
    }

    function toBool(v, d) {
        if (v === true || v === 1 || v === "1" || v === "true") return true;
        if (v === false || v === 0 || v === "0" || v === "false") return false;
        return d;
    }

    function r2(v) {
        return Math.round(v * 100) / 100;
    }

    function fmt(v) {
        var n = Math.round(v * 10) / 10;
        return n + "";
    }

    function poly(points, closed) {
        return { points: points, closed: closed !== false };
    }

    function rectPts(x, y, w, h) {
        return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    }

    // 圆角矩形折线近似：每角 6 段，R<=10mm 时最大偏差 < 0.06mm
    function roundRectPts(x, y, w, h, r) {
        var rr = Math.min(r, w / 2, h / 2);
        if (!(rr > 0.0001)) return rectPts(x, y, w, h);
        var segs = 6;
        var pts = [];
        var corners = [
            [x + w - rr, y + rr, -Math.PI / 2, 0],
            [x + w - rr, y + h - rr, 0, Math.PI / 2],
            [x + rr, y + h - rr, Math.PI / 2, Math.PI],
            [x + rr, y + rr, Math.PI, Math.PI * 1.5]
        ];
        var i, j, a;
        for (i = 0; i < corners.length; i++) {
            for (j = 0; j <= segs; j++) {
                a = corners[i][2] + (corners[i][3] - corners[i][2]) * j / segs;
                pts.push([
                    r2(corners[i][0] + rr * Math.cos(a)),
                    r2(corners[i][1] + rr * Math.sin(a))
                ]);
            }
        }
        return pts;
    }

    function build(input) {
        var p = {}, k;
        for (k in DEFAULTS) {
            if (DEFAULTS.hasOwnProperty(k)) p[k] = DEFAULTS[k];
        }
        if (input) {
            for (k in input) {
                if (input.hasOwnProperty(k) && input[k] !== null && input[k] !== undefined && input[k] !== "") {
                    p[k] = input[k];
                }
            }
        }

        var W = toNum(p.W, DEFAULTS.W);
        var Hd = toNum(p.Hd, DEFAULTS.Hd);
        var D = toNum(p.D, DEFAULTS.D);
        var B = toNum(p.B, DEFAULTS.B);
        var S = toNum(p.S, DEFAULTS.S);
        var X = toNum(p.X, DEFAULTS.X);
        var Z = toNum(p.Z, DEFAULTS.Z);
        var G = toNum(p.G, DEFAULTS.G);
        var R = toNum(p.R, DEFAULTS.R);
        var K = toNum(p.K, DEFAULTS.K);
        var handle = toBool(p.handle, DEFAULTS.handle);
        var handleW = toNum(p.handleW, DEFAULTS.handleW);
        var handleH = toNum(p.handleH, DEFAULTS.handleH);
        var handleTop = toNum(p.handleTop, DEFAULTS.handleTop);
        // bleed：刀模内缩 K，画板 = 刀模 + 2K（专用 PA 文档）
        // trim ：刀模贴画板左下角，出血线画在画板外（已有设计稿，设计完再加出血）
        var layout = (p.layout === "trim") ? "trim" : "bleed";
        var off = layout === "trim" ? 0 : K;

        var errors = [], warnings = [];

        if (!(W > 0)) errors.push("袋宽 W 必须大于 0");
        if (!(Hd > 0)) errors.push("袋身刀模高 Hd 必须大于 0");
        if (!(D > 0)) errors.push("侧深 D 必须大于 0");
        if (!(B > 0)) errors.push("底深 B 必须大于 0");
        if (!(S >= 0) || S >= Math.min(W, D) / 2) errors.push("封边宽 S 必须 >= 0 且小于 W、D 的一半");
        if (!(X >= 0) || X >= Hd) errors.push("侧片顶部下移量 X 必须 >= 0 且小于袋身高 Hd");
        if (!(Z >= 0) || Z > X) errors.push("拉链区高 Z 必须 >= 0 且不大于 X");
        if (!(G >= 0)) errors.push("底片间距 G 必须 >= 0");
        if (!(K >= 0)) errors.push("出血 K 必须 >= 0");
        if (!(R >= 0)) errors.push("圆角 R 必须 >= 0");
        if (handle) {
            if (!(handleW > 0) || handleW > W) errors.push("提手孔宽必须大于 0 且不大于袋宽 W");
            if (!(handleH > 0) || handleH >= X) errors.push("提手孔高必须大于 0 且小于 X");
            if (!(handleTop >= 0) || handleTop + handleH > Hd) errors.push("提手孔距顶距离不合法");
        }
        if (Math.abs(B - D) > 0.001) {
            warnings.push("底深 B（" + fmt(B) + "）与侧深 D（" + fmt(D) + "）不相等：标准八边封要求两者一致，请确认工艺");
        }
        if (errors.length > 0) {
            return {
                ok: false, version: VERSION, errors: errors, warnings: warnings,
                params: { W: W, Hd: Hd, D: D, B: B, S: S, X: X, Z: Z, G: G, R: R, K: K }
            };
        }

        var totalW = 2 * (W + D);
        var totalH = Hd + G + B;
        var artW = totalW + 2 * K;
        var artH = totalH + 2 * K;

        var bodyX = off;
        var bodyY = off + B + G;         // 袋身条左下
        var sideRx = bodyX;             // 右侧片（展开图最左）
        var frontX = bodyX + D;         // 前片
        var sideLx = frontX + W;        // 左侧片
        var backX = sideLx + D;         // 后片
        var bottomX = frontX;           // 底片位于前片正下方
        var bottomY = off;
        var sideH = Hd - X;
        var zipY = bodyY + Hd - X;      // 侧片顶线 / 拉链区下沿

        var dieline = [];
        var crease = [];
        var bleed = [];
        var annLines = [];
        var annTexts = [];

        // ---- 刀模外轮廓 ----
        dieline.push(poly(roundRectPts(sideRx, bodyY, D, sideH, 0)));
        dieline.push(poly(roundRectPts(frontX, bodyY, W, Hd, R)));
        dieline.push(poly(roundRectPts(sideLx, bodyY, D, sideH, 0)));
        dieline.push(poly(roundRectPts(backX, bodyY, W, Hd, R)));
        dieline.push(poly(roundRectPts(bottomX, bottomY, W, B, 0)));

        // ---- 封边内框线（与样本一致：前/后/侧片顶部不内缩，底片四边内缩）----
        dieline.push(poly(rectPts(frontX + S, bodyY + S, W - 2 * S, Hd - S)));
        dieline.push(poly(rectPts(backX + S, bodyY + S, W - 2 * S, Hd - S)));
        dieline.push(poly(rectPts(sideRx + S, bodyY + S, D - 2 * S, sideH - S)));
        dieline.push(poly(rectPts(sideLx + S, bodyY + S, D - 2 * S, sideH - S)));
        dieline.push(poly(rectPts(bottomX + S, bottomY + S, W - 2 * S, B - 2 * S)));

        // ---- 拉链区横线（前/后片：侧片顶线、+Z/2、+Z）----
        if (Z > 0) {
            var zy = [zipY, zipY + Z / 2, zipY + Z];
            var i;
            for (i = 0; i < zy.length; i++) {
                dieline.push(poly([[frontX, r2(zy[i])], [frontX + W, r2(zy[i])]], false));
                dieline.push(poly([[backX, r2(zy[i])], [backX + W, r2(zy[i])]], false));
            }
        }

        // ---- 提手孔（前/后片顶部居中，胶囊形）----
        if (handle) {
            var hx1 = frontX + (W - handleW) / 2;
            var hy = bodyY + Hd - handleTop - handleH;
            dieline.push(poly(roundRectPts(hx1, hy, handleW, handleH, handleH / 2)));
            var hx2 = backX + (W - handleW) / 2;
            dieline.push(poly(roundRectPts(hx2, hy, handleW, handleH, handleH / 2)));
        }

        // ---- 出血边界（bleed：画板四周；trim：刀模外 K，供后续加出血）----
        if (layout === "trim") {
            bleed.push(poly(rectPts(-K, -K, totalW + 2 * K, totalH + 2 * K)));
        } else {
            bleed.push(poly(rectPts(0, 0, artW, artH)));
        }

        // ---- 标注：顶部总宽与分片宽 ----
        var dieTop = off + totalH;
        var dimY = dieTop + K + 6;
        var segY = dieTop + K + 15;
        annLines.push({ x1: bodyX, y1: dimY, x2: bodyX + totalW, y2: dimY });
        annLines.push({ x1: bodyX, y1: dimY - 1.5, x2: bodyX, y2: dimY + 1.5 });
        annLines.push({ x1: bodyX + totalW, y1: dimY - 1.5, x2: bodyX + totalW, y2: dimY + 1.5 });
        annTexts.push({ text: "展开总宽 " + fmt(totalW), x: bodyX + totalW / 2, y: dimY + 2.5, size: 3.5, align: "center" });

        annLines.push({ x1: bodyX, y1: segY, x2: bodyX + totalW, y2: segY });
        var segs = [
            [bodyX, D, "侧 " + fmt(D)],
            [frontX, W, "前 " + fmt(W)],
            [sideLx, D, "侧 " + fmt(D)],
            [backX, W, "后 " + fmt(W)]
        ];
        var s;
        for (s = 0; s < segs.length; s++) {
            annLines.push({ x1: segs[s][0], y1: segY - 1.5, x2: segs[s][0], y2: segY + 1.5 });
            annTexts.push({ text: segs[s][2], x: segs[s][0] + segs[s][1] / 2, y: segY + 2.5, size: 3, align: "center" });
        }
        annLines.push({ x1: bodyX + totalW, y1: segY - 1.5, x2: bodyX + totalW, y2: segY + 1.5 });

        // ---- 标注：左侧总高 ----
        var dimX = off - 4;
        annLines.push({ x1: dimX, y1: off, x2: dimX, y2: off + totalH });
        annLines.push({ x1: dimX - 1.5, y1: off, x2: dimX + 1.5, y2: off });
        annLines.push({ x1: dimX - 1.5, y1: off + totalH, x2: dimX + 1.5, y2: off + totalH });
        annTexts.push({ text: "总高 " + fmt(totalH), x: dimX - 2, y: off + totalH / 2, size: 3.5, align: "right" });

        // ---- 标注：关键内尺寸与图例 ----
        annTexts.push({ text: "袋身 " + fmt(W) + "×" + fmt(Hd) + "  侧/底 " + fmt(D) + "  封边 " + fmt(S) + "  出血 " + fmt(K), x: bodyX, y: -6, size: 3, align: "left" });
        annTexts.push({
            text: "洋红实线 = 刀模/封边线　" + (layout === "trim" ? "绿虚线 = 刀模外 " + fmt(K) + "mm 出血参考" : "绿虚线 = 出血边界（画板边缘）"),
            x: bodyX, y: -10, size: 3, align: "left"
        });

        return {
            ok: true,
            version: VERSION,
            errors: [],
            warnings: warnings,
            params: {
                W: W, Hd: Hd, D: D, B: B, S: S, X: X, Z: Z, G: G, R: R, K: K,
                handle: handle, handleW: handleW, handleH: handleH, handleTop: handleTop
            },
            calc: {
                totalW: r2(totalW), totalH: r2(totalH),
                artW: r2(artW), artH: r2(artH),
                bodyX: r2(bodyX), bodyY: r2(bodyY),
                frontX: r2(frontX), frontY: r2(bodyY),
                sideH: r2(sideH), zipY: r2(zipY)
            },
            layers: {
                dieline: dieline,
                crease: crease,
                bleed: bleed,
                annotation: { lines: annLines, texts: annTexts }
            }
        };
    }

    return {
        VERSION: VERSION,
        DEFAULTS: DEFAULTS,
        build: build
    };
})();

if (typeof module !== "undefined" && module.exports) {
    module.exports = PackAutoGeo;
}
