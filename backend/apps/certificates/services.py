"""Emissão de certificados PDF com QR Code para validação autenticada.

A carga horária é calculada pelas sessões cadastradas da atividade.
Intervalos sobrepostos não são contabilizados duas vezes.
"""

from io import BytesIO

import qrcode

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Image,
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import landscape, A4

from xml.sax.saxutils import escape

from .models import Certificate
from apps.attendance.models import EventAttendance, SubeventAttendance
from apps.events.models import Event, Subevent
from apps.registrations.models import Registration, SubeventRegistration


def workload(activity):
    """Calcula os minutos das sessões dentro do período da atividade."""

    inicio_atividade = activity.starts_at
    fim_atividade = activity.ends_at
    intervalos = []

    for sessao in activity.sessions.all():
        inicio = max(sessao.starts_at, inicio_atividade)
        fim = min(sessao.ends_at, fim_atividade)

        if inicio < fim:
            intervalos.append((inicio, fim))

    if not intervalos:
        return 0

    intervalos.sort(key=lambda intervalo: intervalo[0])

    inicio_atual, fim_atual = intervalos[0]
    segundos_totais = 0

    for inicio, fim in intervalos[1:]:
        if inicio <= fim_atual:
            fim_atual = max(fim_atual, fim)
        else:
            segundos_totais += (
                fim_atual - inicio_atual
            ).total_seconds()

            inicio_atual = inicio
            fim_atual = fim

    segundos_totais += (
        fim_atual - inicio_atual
    ).total_seconds()

    return int(segundos_totais // 60)


def create_pdf(certificate):
    """Gera o PDF do certificado em memória."""

    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=52,
        rightMargin=52,
        topMargin=60,
        bottomMargin=45,
    )

    styles = getSampleStyleSheet()

    styles.add(
        ParagraphStyle(
            name='CertTitleSisa',
            parent=styles['Title'],
            fontSize=27,
            leading=33,
            alignment=TA_CENTER,
            spaceAfter=32,
            textColor=colors.HexColor('#124f5d'),
        )
    )

    styles.add(
        ParagraphStyle(
            name='CertBodySisa',
            parent=styles['Normal'],
            fontSize=15,
            leading=25,
            alignment=TA_CENTER,
        )
    )

    styles.add(
        ParagraphStyle(
            name='CertFooterSisa',
            parent=styles['Normal'],
            fontSize=9,
            leading=14,
            alignment=TA_CENTER,
        )
    )

    name = escape(certificate.participant_name)
    title = escape(certificate.activity_name)

    hours = (
        f'{certificate.workload_minutes // 60}h'
        f'{certificate.workload_minutes % 60:02d}min'
    )

    start = timezone.localtime(
        certificate.activity_starts_at
    ).strftime('%d/%m/%Y %H:%M')

    end = timezone.localtime(
        certificate.activity_ends_at
    ).strftime('%d/%m/%Y %H:%M')

    verify = (
        f'{settings.PUBLIC_BASE_URL}'
        f'/api/v1/certificados/validar/{certificate.code}/'
    )

    qr = qrcode.make(verify)

    qr_buffer = BytesIO()
    qr.save(qr_buffer, format='PNG')
    qr_buffer.seek(0)

    story = [
        Paragraph(
            'CERTIFICADO DE PARTICIPAÇÃO',
            styles['CertTitleSisa'],
        ),
        Paragraph(
            f'Certificamos que <b>{name}</b> participou da '
            f'atividade <b>{title}</b>, realizada no período de '
            f'{start} a {end}, com carga horária de '
            f'<b>{hours}</b>.',
            styles['CertBodySisa'],
        ),
        Spacer(1, 26),
        Paragraph(
            escape(certificate.institution),
            styles['CertBodySisa'],
        ),
        Spacer(1, 15),
        Image(qr_buffer, width=86, height=86),
        Spacer(1, 9),
        Paragraph(
            f'Código de autenticidade: {escape(certificate.code)}',
            styles['CertFooterSisa'],
        ),
        Paragraph(
            escape(verify),
            styles['CertFooterSisa'],
        ),
    ]

    doc.build(story)

    return buffer.getvalue()


def _save_certificate_pdf(certificate):
    """Gera e salva o PDF, removendo o arquivo se ocorrer uma falha."""

    try:
        content = create_pdf(certificate)

        certificate.pdf.save(
            f'{certificate.id}.pdf',
            ContentFile(content),
            save=True,
        )

    except Exception:
        if certificate.pdf.name:
            certificate.pdf.storage.delete(
                certificate.pdf.name
            )

        raise


def _issue_event_certificate(attendance_id, now):
    """Emite certificado de participação em evento."""

    references = (
        EventAttendance.objects
        .filter(pk=attendance_id)
        .values_list(
            'registration_id',
            'registration__event_id',
        )
        .first()
    )

    if references is None:
        return 0, 0

    registration_id, event_id = references

    with transaction.atomic():
        event = Event.objects.select_for_update().get(
            pk=event_id
        )

        registration = Registration.objects.select_for_update().get(
            pk=registration_id
        )

        attendance = EventAttendance.objects.select_for_update().get(
            pk=attendance_id
        )

        if (
            attendance.registration_id != registration.id
            or registration.event_id != event.id
        ):
            return 0, 0

        if (
            not attendance.present
            or registration.status != 'active'
            or event.ends_at > now
            or event.cancelled_at is not None
        ):
            return 0, 0

        if Certificate.objects.filter(
            event_attendance=attendance
        ).exists():
            return 0, 0

        minutes = workload(event)

        if minutes <= 0:
            return 0, 1

        certificate = Certificate.objects.create(
            event_attendance=attendance,
            participant_name=registration.user.full_name,
            activity_name=event.title,
            workload_minutes=minutes,
            activity_starts_at=event.starts_at,
            activity_ends_at=event.ends_at,
        )

        _save_certificate_pdf(certificate)

        return 1, 0


def _issue_subevent_certificate(attendance_id, now):
    """Emite certificado de participação em atividade."""

    references = (
        SubeventAttendance.objects
        .filter(pk=attendance_id)
        .values_list(
            'subevent_registration__registration_id',
            'subevent_registration__registration__event_id',
            'subevent_registration__subevent_id',
            'subevent_registration_id',
        )
        .first()
    )

    if references is None:
        return 0, 0

    (
        registration_id,
        event_id,
        subevent_id,
        subevent_registration_id,
    ) = references

    with transaction.atomic():
        event = Event.objects.select_for_update().get(
            pk=event_id
        )

        registration = Registration.objects.select_for_update().get(
            pk=registration_id
        )

        subevent = Subevent.objects.select_for_update().get(
            pk=subevent_id
        )

        subevent_registration = (
            SubeventRegistration.objects.select_for_update().get(
                pk=subevent_registration_id
            )
        )

        attendance = (
            SubeventAttendance.objects.select_for_update().get(
                pk=attendance_id
            )
        )

        if (
            registration.event_id != event.id
            or subevent.event_id != event.id
            or subevent_registration.registration_id != registration.id
            or subevent_registration.subevent_id != subevent.id
            or attendance.subevent_registration_id
            != subevent_registration.id
        ):
            return 0, 0

        if (
            not attendance.present
            or registration.status != 'active'
            or subevent_registration.status != 'active'
            or subevent.ends_at > now
            or subevent.cancelled_at is not None
            or event.cancelled_at is not None
        ):
            return 0, 0

        if Certificate.objects.filter(
            subevent_attendance=attendance
        ).exists():
            return 0, 0

        minutes = workload(subevent)

        if minutes <= 0:
            return 0, 1

        certificate = Certificate.objects.create(
            subevent_attendance=attendance,
            participant_name=registration.user.full_name,
            activity_name=subevent.title,
            workload_minutes=minutes,
            activity_starts_at=subevent.starts_at,
            activity_ends_at=subevent.ends_at,
        )

        _save_certificate_pdf(certificate)

        return 1, 0


def issue_pending():
    """Emite certificados pendentes de eventos e atividades encerrados."""

    now = timezone.now()

    issued = 0
    skipped = 0

    event_attendances = (
        EventAttendance.objects
        .filter(
            present=True,
            registration__status='active',
            registration__event__ends_at__lte=now,
            registration__event__cancelled_at__isnull=True,
        )
        .values_list('pk', flat=True)
    )

    for attendance_id in event_attendances.iterator():
        amount_issued, amount_skipped = (
            _issue_event_certificate(attendance_id, now)
        )

        issued += amount_issued
        skipped += amount_skipped

    subevent_attendances = (
        SubeventAttendance.objects
        .filter(
            present=True,
            subevent_registration__status='active',
            subevent_registration__registration__status='active',
            subevent_registration__subevent__ends_at__lte=now,
            subevent_registration__subevent__cancelled_at__isnull=True,
            subevent_registration__registration__event__cancelled_at__isnull=True,
        )
        .values_list('pk', flat=True)
    )

    for attendance_id in subevent_attendances.iterator():
        amount_issued, amount_skipped = (
            _issue_subevent_certificate(attendance_id, now)
        )

        issued += amount_issued
        skipped += amount_skipped

    return issued, skipped