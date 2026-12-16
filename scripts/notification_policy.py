"""Respect Windows notification policy at the desktop dispatch boundary."""
import hashlib
import archive

MODULE='out/main/chunks/main-lazy-misc-CQF_Bs76.js'
SHA='da6bbf461d202b7320c8422b6cecdd35c337b6b72cb18994ea7e5411f4b0e5cd'
MARK=b'if(!e.isNotificationSupported())return{delivered:!1,reason:`not-supported`};let _=e.reserveNative?.(c)'
# Leave read state, source filters, mobile routing and the existing inbox alone.
POLICY=(b'if(e.platform==="win32"&&process.env.ORCA_TEAMS_TOAST_MODE==="inbox")'
        b'return{delivered:false,reason:"disabled"};')

def extract(data):
    index,buf=archive.decode(data)
    node=archive.entry(index,MODULE)
    if node.get('unpacked') or node['integrity']['algorithm']!='SHA256':
        raise ValueError('Unsupported notification module')
    start=int(node['offset'])
    raw=buf[start:start+node['size']]
    if node['integrity']!=archive.metadata(raw,node['integrity']['blockSize']):
        raise ValueError('Unexpected notification module digest')
    return raw

def transform(raw):
    if hashlib.sha256(raw).hexdigest()!=SHA or raw.count(MARK)!=1:
        raise ValueError('Unsupported notification dispatcher')
    return raw.replace(MARK,POLICY+MARK)

def update(data):
    raw=extract(data)
    body=transform(raw)
    index,buf=archive.decode(data)
    node=archive.entry(index,MODULE)
    node.update(offset=str(len(buf)),size=len(body),integrity=archive.metadata(body,node['integrity']['blockSize']))
    result=archive.encode(index)+buf+body
    if extract(result)!=body:raise ValueError('Notification write failed')
    return result
