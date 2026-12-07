
from django.db import migrations


def criar_tabela_email_change_request(apps, schema_editor):
    EmailChangeRequest = apps.get_model(
        'accounts',
        'EmailChangeRequest'
    )

    tabela = EmailChangeRequest._meta.db_table

    tabelas_existentes = (
        schema_editor.connection.introspection.table_names()
    )

    if tabela not in tabelas_existentes:
        schema_editor.create_model(EmailChangeRequest)


class Migration(migrations.Migration):

    dependencies = [
        (
            'accounts',
            '0002_organizerrequest_acct_orgreq_pending_ci_uniq_and_more'
        ),
    ]

    operations = [
        migrations.RunPython(
            criar_tabela_email_change_request,
            migrations.RunPython.noop
        ),
    ]
