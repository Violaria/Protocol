"""Project the two listeners from one route table. Missing policy excludes a device route."""


def split_routes(manifest, limits, definitions):
    management = []
    devices = []
    scopes = {
        'Hello': None,
        'Carrier': None,
        'Pairing': 'Devices:Join',
        'Member': 'Devices:Connect',
        'Participant': 'Devices:Connect',
        'Source': 'Devices:Connect',
        'Destination': 'Devices:Connect',
    }
    for row in manifest:
        if len(row) == 6:
            management.append(row)
            continue
        path, method, operation, body, response, scope, policy = row
        caller = policy['Caller']
        exclusive = caller in ('Hello', 'Carrier')
        limit = policy['RequestLimit']
        if (
            set(policy) - {'Caller', 'Exclusive', 'RequestLimit', 'Success'}
            or policy.get('Exclusive', False) is not exclusive
            or scope != scopes[caller]
            or (scope == 'Devices:Connect' and '{DeviceId}' not in path)
            or (caller in ('Participant', 'Source', 'Destination') and '{TransferId}' not in path)
            or (body is None and limit is not None)
            or (body is not None and (limit not in limits or type(limits[limit]) is not int or limits[limit] <= 0))
            or (body is not None and body != 'binary' and body not in definitions)
            or (response is not None and response != 'SSE' and response not in definitions)
            or policy['Success'] not in (101, 200)
            or (policy['Success'] == 101 and (method != 'get' or body or response))
        ):
            raise ValueError(f'Invalid device endpoint policy for {operation}')
        if not exclusive:
            management.append(row[:6])
        devices.append(
            {'Http': row[:6], 'Exclusive': exclusive, **policy, 'RequestBytes': limits[limit] if limit else 0}
        )
    return management, devices
