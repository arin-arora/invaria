from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status

from app.engine.safety_engine import InvariantContractError
from app.repositories.base import IdempotencyConflictError, RepositoryError
from app.schemas.conversation import ConversationEventIn, ConversationRecordSchema
from app.services.ingestion_service import IngestionService

router = APIRouter(prefix='/conversations', tags=['Conversations'])


def _get_ingestion_service(request: Request) -> IngestionService:
    return request.app.state.ingestion_service


@router.post(
    '/evaluate',
    response_model=ConversationRecordSchema,
    response_model_by_alias=True,
    status_code=status.HTTP_200_OK,
    summary='Evaluate and persist a voice-agent conversation',
)
def evaluate_conversation(
    payload: ConversationEventIn,
    request: Request,
) -> ConversationRecordSchema:
    """Validate, normalize, deterministically evaluate, and idempotently persist a conversation."""
    service = _get_ingestion_service(request)
    try:
        record, _replayed = service.evaluate_and_persist(payload)
        return record
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
    except IdempotencyConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except InvariantContractError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f'Safety invariant contract violation: {exc}',
        ) from exc
    except RepositoryError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail='Internal persistence error during conversation evaluation.',
        ) from exc


@router.get(
    '',
    response_model=list[ConversationRecordSchema],
    response_model_by_alias=True,
    summary='List evaluated conversations',
)
def list_conversations(request: Request) -> list[ConversationRecordSchema]:
    """List persisted evaluated conversations ordered by creation time descending."""
    repo = request.app.state.repository
    return repo.list_conversations()


@router.get(
    '/{conversation_id}',
    response_model=ConversationRecordSchema,
    response_model_by_alias=True,
    summary='Retrieve an evaluated conversation by ID',
)
def get_conversation(
    conversation_id: str,
    request: Request,
) -> ConversationRecordSchema:
    """Retrieve a persisted conversation record and its findings by conversation ID."""
    service = _get_ingestion_service(request)
    record = service.get_conversation(conversation_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f'Conversation "{conversation_id}" not found.',
        )
    return record
