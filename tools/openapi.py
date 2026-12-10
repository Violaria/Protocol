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
    if path not in (protocol['prefix'] + '/meta', protocol['prefix'] + '/auth'):
        parameters.append(
            {'in': 'header', 'name': 'Armillary-Protocol', 'required': True, 'schema': {'const': protocol['version']}}
        )
    if operation in [
        'createRun',
        'enqueueSessionInput',
        'createSessionCron',
        'startAgent',
        'continueAgent',
        'sendAgentMessage',
        'recoverAgent',
        'stopAgent',
        'reconcileAgent',
        'recoverRunCandidates',
        'createModelCall',
        'createRecipeRun',
        'createSessionBranch',
    ]:
        parameters.append(
            {
                'in': 'header',
                'name': 'Idempotency-Key',
                'required': True,
                'schema': {'type': 'string', 'minLength': 1, 'maxLength': 128},
            }
        )
    if operation in ['publishConfig', 'deleteConfig']:
        parameters.append(
            {'in': 'header', 'name': 'If-Match', 'required': True, 'schema': {'type': 'string', 'pattern': '^[0-9]+$'}}
        )
    if operation in ['sessionEvents', 'modelCallEvents']:
        parameters.extend(
            [
                {'in': 'header', 'name': 'Last-Event-ID', 'schema': {'type': 'string'}},
                {'in': 'query', 'name': 'after', 'schema': {'type': 'string'}},
            ]
        )
    if operation in ['listJobs', 'jobOutput', 'observeJob', 'triggerHistory', 'sessionCronHistory']:
        parameters.append(
            {
                'in': 'query',
                'name': 'after' if operation in ['jobOutput', 'observeJob'] else 'before',
                'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'},
            }
        )
    if operation == 'listSessionMedia':
        parameters.append({'in': 'query', 'name': 'before', 'schema': {'type': 'string', 'pattern': '^[1-9][0-9]*$'}})
    if operation == 'listSessions':
        parameters.append({'in': 'query', 'name': 'archived', 'schema': {'type': 'boolean', 'default': False}})
    if operation == 'sessionHistory':
        parameters.extend(
            [
                {'in': 'query', 'name': 'before', 'schema': {'type': 'string', 'pattern': '^[1-9][0-9]*$'}},
                {'in': 'query', 'name': 'text', 'schema': {'type': 'string', 'maxLength': 256}},
            ]
        )
    if operation == 'observeWorkspaceLanguage':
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
    if operation in ['agentExecutions', 'agentInbox', 'agentActivities', 'agentTranscript', 'modelSelections']:
        parameters.append(
            {'in': 'query', 'name': 'after', 'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'}}
        )
    if operation in ['listModels', 'listModelCalls', 'listRecipes']:
        parameters.append(
            {'in': 'query', 'name': 'after', 'schema': {'type': 'string', 'minLength': 1, 'maxLength': 256}}
        )
    if operation == 'workflowActivities':
        parameters.extend(
            [
                {
                    'in': 'query',
                    'name': 'stepPath',
                    'required': True,
                    'schema': {'type': 'string', 'minLength': 1, 'maxLength': 512},
                },
                {'in': 'query', 'name': 'after', 'schema': {'type': 'string', 'pattern': '^(0|[1-9][0-9]*)$'}},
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
                    'required': ['error'],
                    'properties': {'error': {'$ref': '#/components/schemas/ErrorInfo'}},
                }
            }
        }
    }
    # Every fault class has one status; an operation can answer with any of them.
    responses = {'200': success}
    for row in faults['classes']:
        responses[str(row['status'])] = {'description': f'Fault class {row["class"]}', **failure}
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
    'info': {'title': 'Armillary Protocol', 'version': protocol['version'] + '.0'},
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
