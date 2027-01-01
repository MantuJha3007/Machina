# Algorithms and numerical methods

Everything here is **implemented** unless marked otherwise.

## Plane-stress finite elements (`fea.py`)

Bilinear quadrilateral (Q4), natural coordinates xi, eta in [-1, 1]:
`N_i = (1 + xi xi_i)(1 + eta eta_i) / 4`, nodes counter-clockwise.

Strain `eps = [eps_x, eps_y, gamma_xy] = B u_e`. Constitutive matrix for E = 1:

    D0 = 1/(1-nu^2) [[1, nu, 0], [nu, 1, 0], [0, 0, (1-nu)/2]]

Element stiffness `k0 = t * sum_{2x2 Gauss} B^T D0 B det(J)`. For square elements it does not
depend on h, so one matrix serves all elements and `K = sum_e E_e k0`. Assembly is a COO->CSC
sum; Dirichlet rows and columns are removed; `K_ff u = f` is solved with SuperLU (symmetric mode).

Boundary conditions: every node on a support edge has u = v = 0. A load's total force is shared
equally by its mesh faces, half to each end node. Supports must remove all three rigid-body modes
(rank test).

Stress is evaluated at element centres. `sigma_vm = sqrt(sx^2 - sx sy + sy^2 + 3 txy^2)`.
Reactions `R = (K U - F)` on fixed dofs.

## SIMP (`topopt.py`)

Design variable x_e in [0,1]. Problem:

    minimise   c(x) = F^T U = sum_e E_e(rho) u_e^T k0 u_e
    subject to K(rho) U = F,   sum_e rho_e <= V* N,   0 <= x <= 1

`E(rho) = E0 (1e-9 + rho^p (1 - 1e-9))`.

**Density filter** (cone weights): `w_ej = max(0, rmin - |c_e - c_j|)`,
`xt = H x`, `H_ej = w_ej / S`. With boundary padding S is the weight sum of a full interior
neighbourhood, so space outside the part counts as void.

**Projection**:
`rho = (tanh(beta eta) + tanh(beta (xt - eta))) / (tanh(beta eta) + tanh(beta (1 - eta)))`.
Passive elements are forced to 1 or 0 after projection.

**Robust formulation** (Wang, Lazarov, Sigmund 2011): the compliance is computed for the eroded
field (eta = 0.7); the volume constraint is applied to the dilated field (eta = 0.3) with its
target rescaled each iteration so the intermediate field (eta = 0.5, the manufactured one) meets
V*: `V_d* = V* N * sum(rho_d) / sum(rho)`.

**Sensitivities**: `dc/drho_e = -p rho_e^(p-1) E0 (1-1e-9) u_e^T k0 u_e`, then
`dc/dx = H^T (dc/drho * drho/dxt)`, zero for passive elements. Volume sensitivity likewise with 1
in place of dc/drho. Verified against central finite differences.

**Optimality Criteria update**: `x_new = clip(x * sqrt(-dc / (lambda dv)), x - m, x + m)` within
[0,1]; lambda found by bisection on the volume. m is per variable: multiplied by 0.6 when the
variable reverses, 1.1 otherwise, capped at the stage limit.

**Continuation** `(p, beta, max iterations, move)`:
cold: (1,1,30,.2) (2,1,30,.2) (3,1,40,.2) (3,2,40,.15) (3,4,40,.1) (3,8,40,.08) (3,16,150,.05);
short (warm start): (3,2,30,.15) (3,4,30,.1) (3,8,30,.08) (3,16,150,.05).

**Convergence**: in a stage, largest change of rho below 0.01 after at least 5 iterations. The run
is "converged" if the last stage converged.

The reported objective history is the eroded-design compliance; the returned `compliance` is that
of the intermediate design.

## Reconstruction

Contour of rho = 0.5 (marching squares), three passes of `0.5 p_i + 0.25 (p_(i-1) + p_(i+1))`,
Douglas-Peucker with tolerance 0.2h, polygonal prism, boolean intersection with the input solid.

## Verification

10-node tetrahedra, linear elastic static step in CalculiX. A load is a uniform traction on its
face, integrated consistently: on a flat 6-node triangle the corner nodes get 0 and each mid-side
node one third of the triangle's share. Compliance `F.U`. Equilibrium error is recorded as
`reaction_error` (not a pass/fail gate). `safety_factor = yield / max vm` over elements farther
than `max(3, min_wall/2)` mm from support and load edges.

Mesh convergence: one refinement (factor 0.65), displacement change below 2 %. This is a two-mesh
check, not a convergence study, and it does not apply to peak stress.

## Manufacturing checks

Raster of the final outline at 0.1-0.25 mm. Thin wall = material removed by opening with radius
wall/2. Narrow slot = gap added by closing with radius tool/2. Sharp corner = added by closing with
radius min_radius. Small blobs are ignored (area thresholds in the code).

## Not implemented (planned or out of scope)
MMA optimizer, stress or displacement constraints inside the optimizer, multiple load cases,
buckling, modal, fatigue, contact, 3D topology optimization, spline reconstruction.
