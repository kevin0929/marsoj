FROM judge0/judge0:1.13.1

# GCC picks up stdc++.h.gch next to the header by itself, so submissions that
# include <bits/stdc++.h> compile several times faster. It only applies when
# the compiler and its flags match the ones used here (Judge0 language ID 54).
USER root
RUN header=/usr/local/gcc-9.2.0/include/c++/9.2.0/x86_64-pc-linux-gnu/bits/stdc++.h \
  && /usr/local/gcc-9.2.0/bin/g++ -x c++-header "$header" -o "$header.gch" \
  && chmod 644 "$header.gch"
USER judge0
