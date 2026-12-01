"""Registro das ações administrativas para auditoria."""

from .models import AuditLog


def audit(actor, action, obj, before=None, after=None):
    """Registra uma ação administrativa e seus dados anteriores e posteriores."""

    authenticated_actor = (
        actor
        if actor and actor.is_authenticated
        else None
    )

    AuditLog.objects.create(
        actor=authenticated_actor,
        action=action,
        entity=obj._meta.label,
        record_id=obj.pk,
        before=before,
        after=after,
    )