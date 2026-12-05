(function () {
    "use strict";

    var cs = new CSInterface();
    var ready = false;
    var timer = null;

    var PRESETS = {
        sample: {
            W: 135, Hd: 265, D: 75, B: 75, S: 10, X: 68.5, Z: 12, G: 0, R: 3, K: 4.5,
            handle: true, handleW: 70, handleH: 20, handleTop: 10
        },
        big: {
            W: 270, Hd: 385, D: 90, B: 90, S: 10, X: 75, Z: 12, G: 0, R: 3, K: 4.5,
            handle: false, handleW: 70, handleH: 20, handleTop: 10
        }
    };

    function $(id) {
        return document.getElementById(id);
    }

    function joinPath(base, rel) {
        var sep = base.indexOf("\\") >= 0 ? "\\" : "/";
        return base + sep + rel.replace(/\//g, sep);
    }

    function setStatus(msg, kind) {
        var el = $("status");
        el.textContent = msg;
        el.className = "status" + (kind ? " " + kind : "");
    }

    function loadEngine(retry) {
        retry = retry || 0;
        var base = cs.getSystemPath(SystemPath.EXTENSION);
        var geo = encodeURIComponent(joinPath(base, "jsx/geometry.jsx"));
        var main = encodeURIComponent(joinPath(base, "jsx/main.jsx"));
        var script = "try{" +
            "$.evalFile(decodeURIComponent(\"" + geo + "\"));" +
            "$.evalFile(decodeURIComponent(\"" + main + "\"));" +
            "\"ok\";" +
            "}catch(e){\"ERR:\"+(e.message||e);}";
        cs.evalScript(script, function (res) {
            if (res === "ok") {
                ready = true;
                setStatus("引擎已加载。修改参数或点击“生成 / 更新”。", "ok");
                return;
            }
            if (retry < 3) {
                setStatus("等待 Illustrator 就绪…");
                setTimeout(function () { loadEngine(retry + 1); }, 900);
                return;
            }
            ready = false;
            setStatus("引擎加载失败：" + (res || "无返回"), "err");
        });
    }

    function num(id) {
        var v = parseFloat($(id).value);
        return isFinite(v) ? v : 0;
    }

    function collect() {
        var D = num("D");
        var link = $("linkBD").checked;
        return {
            target: ($("target") && $("target").value) || "current",
            W: num("W"),
            Hd: num("Hd"),
            D: D,
            B: link ? D : num("B"),
            S: num("S"),
            X: num("X"),
            Z: num("Z"),
            G: num("G"),
            R: num("R"),
            K: num("K"),
            handle: $("handle").checked,
            handleW: num("handleW"),
            handleH: num("handleH"),
            handleTop: num("handleTop")
        };
    }

    function render(d) {
        if (!d || !d.ok) {
            var msg = (d && d.errors && d.errors.length) ? d.errors.join("；") : "参数不合法";
            setStatus(msg, "err");
            $("dieSize").textContent = "—";
            $("artSize").textContent = "—";
            $("sideH").textContent = "—";
            return;
        }
        var c = d.calc;
        $("dieSize").textContent = c.totalW.toFixed(1) + " × " + c.totalH.toFixed(1);
        $("artSize").textContent = c.artW.toFixed(1) + " × " + c.artH.toFixed(1);
        $("sideH").textContent = c.sideH.toFixed(1);
        var text = "已生成：" + (d.docName || "PA 文档");
        if (d.target === "current") {
            if (d.align === "die") {
                text += "（已自动对齐现有刀模）";
            } else if (d.layout === "trim") {
                text += "（按画板左下角对齐，出血后加）";
            } else {
                text += "（按含出血画板对齐）";
            }
        }
        var kind = "ok";
        if (d.warnings && d.warnings.length) {
            text += "（" + d.warnings.join("；") + "）";
            kind = "warn";
        }
        setStatus(text, kind);
    }

    function push(forceNew) {
        if (!ready) {
            return;
        }
        var params = collect();
        var encoded = encodeURIComponent(JSON.stringify(params));
        var script = "PackAuto.update(decodeURIComponent(\"" + encoded + "\"), \"" + (forceNew ? "1" : "0") + "\")";
        setStatus("生成中…");
        cs.evalScript(script, function (res) {
            if (!res || res === "EvalScript error.") {
                setStatus("生成失败：ExtendScript 调用错误（请确认在 Illustrator 中运行）", "err");
                return;
            }
            var data;
            try {
                data = JSON.parse(decodeURIComponent(res));
            } catch (e) {
                setStatus("生成失败：无法解析返回数据", "err");
                return;
            }
            render(data);
        });
    }

    function schedule() {
        if (timer) {
            clearTimeout(timer);
        }
        timer = setTimeout(function () {
            timer = null;
            push(false);
        }, 450);
    }

    function applyPreset(key) {
        var p = PRESETS[key], k;
        if (!p) {
            return;
        }
        for (k in p) {
            if (p.hasOwnProperty(k) && $(k) && $(k).type !== "checkbox") {
                $(k).value = p[k];
            }
        }
        $("handle").checked = !!p.handle;
        $("handleRow").style.display = p.handle ? "" : "none";
        $("linkBD").checked = true;
        $("B").disabled = true;
        $("B").value = p.D;
        schedule();
    }

    function bind() {
        var inputs = document.querySelectorAll("input[type=number]"), i;
        for (i = 0; i < inputs.length; i++) {
            inputs[i].addEventListener("input", schedule);
            inputs[i].addEventListener("change", schedule);
        }
        $("linkBD").addEventListener("change", function () {
            $("B").disabled = this.checked;
            if (this.checked) {
                $("B").value = $("D").value;
            }
            schedule();
        });
        $("handle").addEventListener("change", function () {
            $("handleRow").style.display = this.checked ? "" : "none";
            schedule();
        });
        $("preset").addEventListener("change", function () {
            applyPreset(this.value);
        });
        var targetSel = $("target");
        if (targetSel) {
            try {
                var savedTarget = window.localStorage.getItem("packauto.target");
                if (savedTarget === "current" || savedTarget === "new") {
                    targetSel.value = savedTarget;
                }
            } catch (e) {}
            targetSel.addEventListener("change", function () {
                try { window.localStorage.setItem("packauto.target", targetSel.value); } catch (e) {}
                schedule();
            });
        }
        $("draw").addEventListener("click", function () {
            push(false);
        });
        $("newDoc").addEventListener("click", function () {
            push(true);
        });
    }

    function init() {
        bind();
        loadEngine(0);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
