
"""Geração dos relatórios administrativos em PDF."""

from io import BytesIO
from xml.sax.saxutils import escape

from django.http import FileResponse

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    LongTable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    TableStyle,
)


def _texto(valor):
    """Converte valores em texto seguro para uso em Paragraph."""

    if valor is None or valor == '':
        return '—'

    return escape(str(valor))


def _gerar_pdf(titulo, cabecalhos, linhas, nome_arquivo, larguras=None):
    """Monta um PDF tabular com quebra de página e cabeçalho repetido."""

    buffer = BytesIO()

    documento = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=24,
        leftMargin=24,
        topMargin=28,
        bottomMargin=28,
    )

    estilos = getSampleStyleSheet()

    elementos = [
        Paragraph(_texto(titulo), estilos['Title']),
        Spacer(1, 14),
    ]

    estilo_celula = estilos['BodyText']
    estilo_celula.fontSize = 7
    estilo_celula.leading = 9

    dados = [[
        Paragraph(f'<b>{_texto(cabecalho)}</b>', estilo_celula)
        for cabecalho in cabecalhos
    ]]

    for linha in linhas:
        dados.append([
            Paragraph(_texto(valor), estilo_celula)
            for valor in linha
        ])

    tabela = LongTable(
        dados,
        colWidths=larguras,
        repeatRows=1,
        hAlign='LEFT',
    )

    tabela.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey),
        ('GRID', (0, 0), (-1, -1), 0.35, colors.grey),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))

    elementos.append(tabela)
    documento.build(elementos)

    buffer.seek(0)

    return FileResponse(
        buffer,
        as_attachment=True,
        filename=nome_arquivo,
        content_type='application/pdf',
    )


def relatorio_participantes(usuarios):
    """Gera o relatório geral de usuários e histórico de inscrições."""

    linhas = []

    nomes_acoes = {
        'created': 'inscrição realizada',
        'cancelled': 'inscrição cancelada',
        'reactivated': 'inscrição reativada',
    }

    for usuario in usuarios:
        inscricoes = list(
            usuario.registrations
            .select_related('event')
            .prefetch_related('history')
            .order_by('-registered_at')
        )

        historico_participacao = []

        for inscricao in inscricoes:
            acoes = list(inscricao.history.order_by('created_at'))

            if acoes:
                historico_participacao.extend(
                    (
                        f'{inscricao.event.title}: '
                        f'{nomes_acoes.get(acao.action, acao.action)} '
                        f'em {acao.created_at:%d/%m/%Y}'
                    )
                    for acao in acoes
                )
            else:
                historico_participacao.append(
                    f'{inscricao.event.title} '
                    f'({inscricao.get_status_display()})'
                )

        historico = (
            '; '.join(historico_participacao)
            if historico_participacao
            else 'Sem inscrições'
        )

        linhas.append([
            usuario.full_name,
            usuario.email,
            usuario.get_role_display(),
            'Ativo' if usuario.is_active else 'Inativo',
            len(inscricoes),
            historico,
        ])

    return _gerar_pdf(
        'Relatório geral de participantes e usuários',
        [
            'Nome',
            'E-mail',
            'Perfil',
            'Situação',
            'Inscrições',
            'Histórico de participação',
        ],
        linhas,
        'sisa-relatorio-participantes.pdf',
        [115, 130, 65, 55, 45, 300],
    )


def relatorio_eventos(eventos):
    """Gera o relatório geral de eventos."""

    linhas = []

    for evento in eventos:
        responsavel = (
            evento.organizer.full_name
            if evento.organizer
            else 'Responsável pendente'
        )

        linhas.append([
            evento.title,
            evento.event_type,
            responsavel,
            evento.starts_at.strftime('%d/%m/%Y %H:%M'),
            evento.ends_at.strftime('%d/%m/%Y %H:%M'),
            (
                f'{evento.registration_opens_at:%d/%m/%Y} a '
                f'{evento.registration_closes_at:%d/%m/%Y}'
            ),
            evento.capacity,
            evento.registrations.filter(status='active').count(),
            evento.status,
        ])

    return _gerar_pdf(
        'Relatório geral de eventos',
        [
            'Evento',
            'Tipo',
            'Responsável',
            'Início',
            'Fim',
            'Período de inscrição',
            'Vagas',
            'Inscrições ativas',
            'Situação',
        ],
        linhas,
        'sisa-relatorio-eventos.pdf',
        [125, 65, 100, 65, 65, 95, 40, 40, 65],
    )


def relatorio_evento_detalhado(evento):
    """Gera o relatório detalhado de um evento e suas atividades."""

    participantes_evento = (
        evento.registrations
        .filter(status='active')
        .select_related('user')
        .order_by('user__full_name')
    )

    nomes_evento = ', '.join(
        (
            f'{inscricao.user.full_name} '
            f'({inscricao.user.email})'
        )
        for inscricao in participantes_evento
    ) or 'Sem participantes inscritos'

    responsavel = (
        evento.organizer.full_name
        if evento.organizer
        else 'Responsável pendente'
    )

    total_inscritos = participantes_evento.count()

    linhas = [
        ['Evento', evento.title, 'Tipo', evento.event_type],
        ['Responsável', responsavel, 'Situação', evento.status],
        [
            'Período',
            (
                f'{evento.starts_at:%d/%m/%Y %H:%M} a '
                f'{evento.ends_at:%d/%m/%Y %H:%M}'
            ),
            'Capacidade',
            evento.capacity,
        ],
        [
            'Inscrições',
            f'{total_inscritos} ativas de {evento.capacity}',
            'Local',
            evento.location,
        ],
        [
            'Período de inscrição',
            (
                f'{evento.registration_opens_at:%d/%m/%Y %H:%M} a '
                f'{evento.registration_closes_at:%d/%m/%Y %H:%M}'
            ),
            'Participantes',
            f'{total_inscritos} ativos',
        ],
        ['Lista do evento', nomes_evento, '', ''],
        ['', '', '', ''],
        ['ATIVIDADES', 'Capacidade', 'Inscritos ativos', 'Participantes'],
    ]

    atividades = evento.subevents.all().order_by('starts_at')

    for atividade in atividades:
        inscricoes = (
            atividade.registrations
            .filter(status='active')
            .select_related('registration__user')
            .order_by('registration__user__full_name')
        )

        nomes = ', '.join(
            (
                f'{item.registration.user.full_name} '
                f'({item.registration.user.email})'
            )
            for item in inscricoes
        ) or 'Sem participantes'

        linhas.append([
            atividade.title,
            atividade.capacity,
            inscricoes.count(),
            nomes,
        ])

    if not atividades.exists():
        linhas.append([
            'Nenhuma atividade cadastrada',
            '—',
            '—',
            '—',
        ])

    return _gerar_pdf(
        f'Relatório detalhado do evento: {evento.title}',
        ['Informação', 'Valor', 'Informação', 'Valor'],
        linhas,
        f'sisa-evento-{evento.pk}-relatorio.pdf',
        [110, 180, 110, 200],
    )
