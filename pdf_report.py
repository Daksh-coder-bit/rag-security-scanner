from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import letter
from datetime import datetime

def generate_pdf_report(scan_data):

    filename = f"security_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"

    styles = getSampleStyleSheet()

    elements = []

    elements.append(Paragraph("AI Security Scan Report", styles['Title']))
    elements.append(Spacer(1,20))

    elements.append(Paragraph(f"Payload / URL: {scan_data['payload']}", styles['Normal']))
    elements.append(Paragraph(f"Attack Type: {scan_data['attack']}", styles['Normal']))
    elements.append(Paragraph(f"Confidence: {scan_data['confidence']}", styles['Normal']))
    elements.append(Spacer(1,20))

    elements.append(Paragraph("Explanation", styles['Heading2']))
    elements.append(Paragraph(scan_data["explanation"], styles['Normal']))

    doc = SimpleDocTemplate(filename, pagesize=letter)
    doc.build(elements)

    return filename
