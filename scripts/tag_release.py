"""Maintainer only. Create and verify a local annotated tag. No network calls."""
from teams_update import git, pack, signature, verify, version, require, ROOT
import sys

def tag_release(v,core):
    version(v)
    version(core)
    tag='v'+v+'-preview'
    commit=git('rev-parse','HEAD').decode().strip()
    digest,files=pack(ROOT,commit)
    require(('version:"'+v+'"').encode() in files['scripts/notification_policy.py'])
    require(("if version()!='"+core+"'").encode() in files['scripts/build.py'])
    msg=' '.join(['teams-v1',v,core,commit,digest])
    sig=signature(msg)
    signature(msg,sig)
    git('tag','-a',tag,commit,'-m',msg+'\n'+sig)
    verify(ROOT,v,git('cat-file','tag',tag).decode())
    print('Verified',tag,commit)

if __name__=='__main__':tag_release(*sys.argv[1:])
