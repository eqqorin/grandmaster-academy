The first attempt at recording the two builds aborted on the condition
that nodes and depth must be positive and the line nonempty. It saved
no results. Keep all such cases and score them as failures. List
unverified mate scores separately. Maintain the planned comparison
between control and quiescence. Add the guard as a third exploratory
column on exactly the same games. The original rook and queen scores for
the guard are already known. Use zero-based report and game numbers from
the previous branch archive and zero-based row numbers in the output.
