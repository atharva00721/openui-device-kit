from pathlib import Path
for name in ['barrier.cpp','thread.cpp','atomic.cpp','shared_mutex.cpp','future.cpp','condition_variable.cpp','condition_variable_destructor.cpp','mutex.cpp','mutex_destructor.cpp']:
 p=Path('.toolchain/ziglang/lib/libcxx/src')/name
 s=p.read_text()
 if not s.startswith('#if !defined(__wasi__)'):
    p.write_text('#if !defined(__wasi__)\n'+s+'\n#endif\n')
