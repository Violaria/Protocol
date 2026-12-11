#!/usr/bin/env python3
"""Render OpenAPI 3.1 from the shared schema and checked-in route manifest."""

import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
schema = json.loads((root / 'schema/protocol.json').read_text())
protocol = json.loads((root / 'registries/protocol.json').read_text())
faults = json.loads((root / 'registries/faults.json').read_text())
defs = json.loads(json.dumps(schema['$defs']).replace('#/$defs/', '#/components/schemas/'))
paths = {}
for route in json.loads((root / 'http/routes.json').read_text()):
    path, method, operation, body, response, scope = route
    parameters = []
    for segment in path.split('/'):
        if segment.startswith('{'):
            parameters.append({'in': 'path', 'name': segment[1:-1], 'required': True, 'schema': {'type': 'string'}})
    if path not in (protocol['Prefix'] + '/Meta', protocol['Prefix'] + '/Auth'):
        parameters.append(
            {'in': 'header', 'name': 'Armillary-Protocol', 'required': True, 'schema': {'const': protocol['Version']}}
        )
    if operation in [
        'CreateRun',
        'EnqueueSessionInput',
        'CreateSessionCron',
        'StartAgent',
        'ContinueAgent',
        'SendAgentMessage',
        'RecoverAgent',
        'StopAgent',
        'ReconcileAgent',
        'RecoverRunCandidates',
        'CreateModelCall',
        'CreateRecipeRun',
        'CreateSessionBranch',
    ]:
        parameters.append(
            {
                'in': 'header',
                'name': 'Idempotency-Key',
                'required': True,
                'schema': {'type': 'string', 'minLength': 1, 'maxLength': 128},
            }
        )
    if operation in ['PublishConfig', 'DeleteConfig']:
        parameters.append(
            {'in': 'header', 'name': 'If-Match', 'required': True, 'schema': {'type': 'string', 'pattern': '^[0-9]+$'}}
        )
    if operation in ['SessionEvents', 'ModelCallEvents']:
        parameters.extend(
            [
                {'in': 'header', 'name': 'Last-Event-ID', 'schema': {'type': 'string'}},
                {'in': 'query', 'name': 'After', 'schema': {'type': 'string'}},
            ]
        )
    if operation in ['ListJobs', 'JobOutput', 'ObserveJob', 'TriggerHistory', 'SessionCronHistory']:
        parameters.append(
            {
                'in': 'query',
                'name': 'After' if operation in ['JobOutput', 'ObserveJob'] else 'Before',
                'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'},
            }
        )
    if operation == 'ListSessionMedia':
        parameters.append({'in': 'query', 'name': 'Before', 'schema': {'type': 'string', 'pattern': '^[1-9][0-9]*$'}})
    if operation == 'ListSessions':
        parameters.append({'in': 'query', 'name': 'Archived', 'schema': {'type': 'boolean', 'default': False}})
    if operation == 'SessionHistory':
        parameters.extend(
            [
                {'in': 'query', 'name': 'Before', 'schema': {'type': 'string', 'pattern': '^[1-9][0-9]*$'}},
                {'in': 'query', 'name': 'Text', 'schema': {'type': 'string', 'maxLength': 256}},
            ]
        )
    if operation == 'ObserveWorkspaceLanguage':
        arguments = schema['$defs']['WorkspaceLanguageQuery']
        parameters.extend(
            {
                'in': 'query',
                'name': name,
                'required': name in arguments['required'],
                'schema': definition,
            }
            for name, definition in arguments['properties'].items()
        )
    if operation in ['AgentExecutions', 'AgentInbox', 'AgentActivities', 'AgentTranscript', 'ModelSelections']:
        parameters.append(
            {'in': 'query', 'name': 'After', 'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'}}
        )
    if operation in ['ListModels', 'ListModelCalls', 'ListRecipes']:
        parameters.append(
            {'in': 'query', 'name': 'After', 'schema': {'type': 'string', 'minLength': 1, 'maxLength': 256}}
        )
    if operation == 'WorkflowActivities':
        parameters.extend(
            [
                {
                    'in': 'query',
                    'name': 'StepPath',
                    'required': True,
                    'schema': {'type': 'string', 'minLength': 1, 'maxLength': 512},
                },
                {'in': 'query', 'name': 'After', 'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'}},
            ]
        )
    success = {'description': 'Successful response'}
    if response == 'SSE':
        success['content'] = {'text/event-stream': {'schema': {'type': 'string'}}}
    elif response:
        success['content'] = {'application/json': {'schema': {'$ref': f'#/components/schemas/{response}'}}}
    else:
        success['content'] = {'application/json': {'schema': {}}}
    failure = {
        'content': {
            'application/json': {
                'schema': {
                    'type': 'object',
                    'required': ['Error'],
                    'properties': {'Error': {'$ref': '#/components/schemas/ErrorInfo'}},
                }
            }
        }
    }
    # Every fault class has one status; an operation can answer with any of them.
    responses = {'200': success}
    for row in faults['Classes']:
        responses[str(row['Status'])] = {'description': f'Fault class {row["Class"]}', **failure}
    required = [scope] if scope else []
    op = {
        'operationId': operation,
        'security': [{'bearer': required}, {'sessionCookie': required}],
        'parameters': parameters,
        'responses': responses,
    }
    if body == 'binary':
        op['requestBody'] = {
            'required': True,
            'content': {'application/octet-stream': {'schema': {'type': 'string', 'format': 'binary'}}},
        }
    elif body:
        op['requestBody'] = {
            'required': True,
            'content': {
                'application/json': {'schema': {'$ref': f'#/components/schemas/{body}'} if body != '*' else {}}
            },
        }
    paths.setdefault(path, {})[method] = op
result = {
    'openapi': '3.1.0',
    'info': {'title': 'Armillary Protocol', 'version': protocol['Version'] + '.0'},
    'jsonSchemaDialect': 'https://json-schema.org/draft/2020-12/schema',
    'paths': paths,
    'components': {
        'schemas': defs,
        'securitySchemes': {
            'bearer': {'type': 'http', 'scheme': 'bearer'},
            'sessionCookie': {'type': 'apiKey', 'in': 'cookie', 'name': 'armillarium_session'},
        },
    },
}
out = json.dumps(result, ensure_ascii=False, indent=2) + '\n'
target = root / 'http/openapi.json'
if '--check' in sys.argv:
    if not target.exists() or target.read_text() != out:
        raise SystemExit('OpenAPI is stale')
else:
    target.write_text(out)
