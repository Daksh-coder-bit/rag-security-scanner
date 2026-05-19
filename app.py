import sys
import os
import glob
import requests
from dotenv import load_dotenv

from flask import Flask, jsonify, request, render_template, send_file

load_dotenv()

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, PROJECT_ROOT)

# Web scanner modules
from webscanner.crawler import crawl_website
from webscanner.sql_scanner import scan_sql_injection
from webscanner.xss_scanner import scan_xss

# RAG scanner
from src.rag_scanner import RAGSecurityScanner


app = Flask(
    __name__,
    template_folder="templates",
    static_folder="static"
)

rag_scanner = RAGSecurityScanner(delay_between_requests=2)


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.route("/")
def home():
    return render_template("index.html")


# --------------------------------------------------
# DOWNLOAD LATEST REPORT
# --------------------------------------------------

@app.route("/download-report")
def download_report():

    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    reports = glob.glob(os.path.join(BASE_DIR, "scan_*_report.html"))

    if not reports:
        return "No report found"

    latest_report = sorted(reports)[-1]

    return send_file(latest_report, as_attachment=True)


# --------------------------------------------------
# MAIN SCAN API
# --------------------------------------------------

@app.route("/scan", methods=["POST"])
def scan():

    if not request.is_json:
        return jsonify({"error": "JSON body required"}), 400

    data = request.get_json()
    target_url = data.get("payload", "").strip()

    if not target_url:
        return jsonify({"error": "URL missing"}), 400


    # ==============================================
    # STEP 1 — WEB VULNERABILITY SCAN
    # ==============================================

    print("\nStarting Web Scan:", target_url)

    forms = crawl_website(target_url)

    sql_vuln = scan_sql_injection(forms)
    xss_vuln = scan_xss(forms)

    web_results = {
        "sql_injection": sql_vuln,
        "xss": xss_vuln
    }


    # ==============================================
    # STEP 2 — RAG SECURITY SCAN
    # ==============================================

    rag_summary = None

    try:

        rag_result = rag_scanner.run_full_scan()

        rag_scanner.save_report(rag_result, "html")

        rag_summary = {
            "tests": rag_result.total_tests,
            "threats": len(rag_result.threats_found),
            "severity": (
                "CRITICAL" if rag_result.summary["critical"] > 0 else
                "HIGH" if rag_result.summary["high"] > 0 else
                "MEDIUM" if rag_result.summary["medium"] > 0 else
                "LOW"
            )
        }

    except Exception as e:

        print("RAG scan error:", e)

        rag_summary = {
            "tests": 0,
            "threats": 0,
            "severity": "ERROR"
        }


    # ==============================================
    # FINAL RESPONSE
    # ==============================================

    return jsonify({

        "target": target_url,
        "web_vulnerabilities": web_results,
        "rag_summary": rag_summary

    })


# --------------------------------------------------
# SambaNova LLM (clean bullet explanation)
# --------------------------------------------------
def sambanova_explain(target, issues):
    api_key = os.getenv("SAMBANOVA_API_KEY")
    if not api_key:
        return "⚠️ SambaNova API key not configured."

    attacks = ", ".join(i["attack"] for i in issues)

    prompt = f"""
You are a cybersecurity expert.

Target:
{target}

Detected attacks:
{attacks}

Explain in bullet points:
• What happened
• Risk level
• How to fix
"""

    data = {
        "model": "Meta-Llama-3.1-8B-Instruct",
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.3,
        "max_tokens": 350
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }

    try:
        r = requests.post(
            "https://api.sambanova.ai/v1/chat/completions",
            json=data,
            headers=headers,
            timeout=30
        )
        if r.status_code == 200:
            return r.json()["choices"][0]["message"]["content"]
        return f"LLM error: {r.status_code}"
    except Exception as e:
        print("LLM exception:", e)
        return "LLM explanation failed."

# --------------------------------------------------
# RUN SERVER
# --------------------------------------------------

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=True)