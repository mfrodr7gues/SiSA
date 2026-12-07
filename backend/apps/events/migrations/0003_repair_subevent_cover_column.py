from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('events', '0002_event_event_registration_before_start'),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
                ALTER TABLE events_subevent
                ADD COLUMN IF NOT EXISTS cover
                varchar(100) NOT NULL DEFAULT '';
            """,
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.RunSQL(
            sql="""
                ALTER TABLE events_subevent
                ALTER COLUMN cover DROP DEFAULT;
            """,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]