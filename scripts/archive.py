"""Write ASAR metadata for unpacked modules without changing the packed payload."""
import hashlib,json,struct

def encode(index):
    header=json.dumps(index,ensure_ascii=False,separators=(',',':')).encode('utf8')
    padded=(len(header)+3)&~3
    return struct.pack('<IIII',4,8+padded,4+padded,len(header))+header.ljust(padded,b'\0')

def decode(data):
    block,span,size,n=struct.unpack_from('<IIII',data)
    if block!=4 or span!=size+4 or size!=4+((n+3)&~3) or len(data)<span+8:
        raise ValueError('Bad ASAR header')
    return json.loads(data[16:16+n]),data[span+8:]

def entry(index,path):
    for name in path.split('/'):
        index=index['files'][name]
    return index

def metadata(content,block):
    if not isinstance(block,int) or block<=0:raise ValueError('Invalid block size')
    digest=lambda b: hashlib.sha256(b).hexdigest()
    return {'algorithm':'SHA256','hash':digest(content),'blockSize':block,
            'blocks':[digest(content[i:i+block]) for i in range(0,len(content),block)]}

def update(data,contents):
    index,payload=decode(data)
    for path,content in contents.items():
        node=entry(index,path)
        if not node.get('unpacked') or node['integrity'].get('algorithm')!='SHA256':
            raise ValueError('Unsupported module '+path)
        node['size']=len(content)
        node['integrity']=metadata(content,node['integrity']['blockSize'])
    return encode(index)+payload

def verify(data,contents):
    index,_=decode(data)
    for path,body in contents.items():
        node=entry(index,path)
        if not node.get('unpacked') or node['size']!=len(body):
            raise ValueError(f"{path}: manifest size {node['size']} actual {len(body)}")
        if node['integrity']!=metadata(body,node['integrity']['blockSize']):
            raise ValueError('Digest mismatch for '+path)
